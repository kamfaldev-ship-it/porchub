-- PorcHub · étape 4 : gestion d'un spot en ligne, réponses aux avis et statistiques.
-- À exécuter après le script des vendeurs. Peut être relancé sans risque.
--
-- Changement de nom, commune ou adresse demandé par un vendeur (colonne « pending_identity ») :
--   accepter : select public.approve_identity('identifiant-du-spot');
--   refuser  : vider la colonne « pending_identity » dans Table Editor.

alter table public.spots add column if not exists closed_until date;
alter table public.spots add column if not exists pending_identity jsonb;
alter table public.spots add column if not exists published_at timestamptz;
alter table public.reviews add column if not exists reply text not null default '' check (char_length(reply) <= 500);
alter table public.reviews add column if not exists replied_at timestamptz;

-- Date de mise en ligne, pour la notification du vendeur.
create or replace function public.stamp_published()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.published and not old.published then new.published_at := now(); end if;
  return new;
end;
$$;
revoke all on function public.stamp_published() from public, anon, authenticated;
drop trigger if exists stamp_published on public.spots;
create trigger stamp_published before update of published on public.spots for each row execute function public.stamp_published();

-- Motif de signalement ajouté pour les vendeurs.
alter table public.reports drop constraint if exists reports_reason_check;
alter table public.reports add constraint reports_reason_check check (reason in (
  'Spot fermé définitivement', 'Adresse fausse', 'Horaires ou prix faux', 'Contenu inapproprié', 'Autre problème',
  'Propos insultants', 'Faux avis', 'Publicité ou spam', 'Photo choquante', 'Informations fausses sur mon spot'));

/* ---------- Statistiques : de simples compteurs par jour, sans identité ---------- */
create table if not exists public.spot_stats (
  spot_id text not null references public.spots (id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('view', 'call', 'route', 'favorite')),
  n integer not null default 1,
  primary key (spot_id, day, kind)
);
alter table public.spot_stats enable row level security;
revoke all on table public.spot_stats from anon, authenticated;

create or replace function public.record_event(p_spot text, p_kind text)
returns void language sql security definer set search_path = '' as $$
  insert into public.spot_stats as t (spot_id, day, kind)
  select s.id, (now() at time zone 'utc')::date, p_kind
  from public.spots s
  where s.id = p_spot and s.published and s.owner_id is not null and s.owner_id is distinct from auth.uid()
    and p_kind in ('view', 'call', 'route', 'favorite')
  on conflict (spot_id, day, kind) do update set n = least(t.n + 1, 100000);
$$;

/* ---------- Tout l'espace vendeur en une lecture ---------- */
create or replace function public.vendor_space()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'spot', jsonb_build_object(
      'id', s.id, 'name', s.name, 'type', s.type, 'commune', s.commune, 'address', s.address, 'landmark', s.landmark,
      'phone', s.phone, 'hours', s.hours, 'price_min', s.price_min, 'price_max', s.price_max, 'dishes', s.dishes,
      'menu', s.menu, 'published', s.published, 'closed_until', s.closed_until, 'pending_identity', s.pending_identity,
      'published_at', s.published_at),
    'reviews', coalesce((
      select jsonb_agg(x order by x.updated_at desc) from (
        select v.id, coalesce(nullif(p.display_name, ''), 'Utilisateur') as author, v.commune, v.stars, v.body,
          v.created_at, v.updated_at, v.reply, v.replied_at
        from public.reviews v left join public.profiles p on p.id = v.user_id
        where v.spot_id = s.id and v.status = 'published'
        order by v.updated_at desc limit 200
      ) x), '[]'::jsonb),
    'stats', coalesce((
      select jsonb_agg(jsonb_build_object('day', t.day, 'kind', t.kind, 'n', t.n))
      from public.spot_stats t
      where t.spot_id = s.id and t.day > (now() at time zone 'utc')::date - 60), '[]'::jsonb))
  from public.spots s
  where s.owner_id = auth.uid();
$$;

/* ---------- Modifications d'un spot en ligne ---------- */
create or replace function public.vendor_spot_id()
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  found_id text;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select s.id into found_id from public.spots s where s.owner_id = auth.uid() and s.published;
  if found_id is null then raise exception 'Spot pas encore en ligne'; end if;
  return found_id;
end;
$$;
revoke all on function public.vendor_spot_id() from public, anon, authenticated;

create or replace function public.vendor_save_hours(p_hours jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  mine text := public.vendor_spot_id();
  v_day jsonb;
  v_open numeric;
  v_close numeric;
begin
  if p_hours is null or jsonb_typeof(p_hours) <> 'array' then raise exception 'SPOT_INVALIDE hours'; end if;
  if jsonb_array_length(p_hours) <> 7 then raise exception 'SPOT_INVALIDE hours'; end if;
  for v_day in select * from jsonb_array_elements(p_hours) loop
    continue when jsonb_typeof(v_day) = 'null';
    if jsonb_typeof(v_day) <> 'object' or jsonb_typeof(v_day -> 'open') is distinct from 'number' or jsonb_typeof(v_day -> 'close') is distinct from 'number' then
      raise exception 'SPOT_INVALIDE hours';
    end if;
    v_open := (v_day ->> 'open')::numeric;
    v_close := (v_day ->> 'close')::numeric;
    if v_open <> trunc(v_open) or v_close <> trunc(v_close) or v_open not between 0 and 23 or v_close <= v_open or v_close > v_open + 24 then
      raise exception 'SPOT_INVALIDE hours';
    end if;
  end loop;
  if not exists (select 1 from jsonb_array_elements(p_hours) e where jsonb_typeof(e) <> 'null') then raise exception 'SPOT_INVALIDE hours'; end if;
  update public.spots set hours = p_hours where id = mine;
end;
$$;

-- « Fermé » jusqu'à cette date incluse (heure d'Abidjan = UTC) ; null : réouverture.
create or replace function public.vendor_close(p_until date)
returns void language plpgsql security definer set search_path = '' as $$
declare
  mine text := public.vendor_spot_id();
  today date := (now() at time zone 'utc')::date;
begin
  if p_until is not null and (p_until < today or p_until > today + 90) then raise exception 'SPOT_INVALIDE closed'; end if;
  update public.spots set closed_until = p_until where id = mine;
end;
$$;

-- Le menu complet ; le plat à l'étoile passe en tête de la fiche rapide.
create or replace function public.vendor_save_menu(p_menu jsonb, p_star integer, p_min integer, p_max integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  mine text := public.vendor_spot_id();
  v_item jsonb;
  v_name text;
  v_clean jsonb := '[]';
  v_dishes jsonb := '[]';
  v_count integer;
  i integer;
begin
  if p_menu is null or jsonb_typeof(p_menu) <> 'array' then raise exception 'SPOT_INVALIDE menu'; end if;
  v_count := jsonb_array_length(p_menu);
  if v_count > 30 then raise exception 'SPOT_INVALIDE menu'; end if;
  for v_item in select * from jsonb_array_elements(p_menu) loop
    v_name := btrim(coalesce(v_item ->> 'name', ''));
    if char_length(v_name) not between 2 and 60 or coalesce(v_item ->> 'price', '') !~ '^[0-9]{1,6}$' then raise exception 'SPOT_INVALIDE menu'; end if;
    if (v_item ->> 'price')::integer not between 100 and 200000 then raise exception 'SPOT_INVALIDE menu'; end if;
    v_clean := v_clean || jsonb_build_array(jsonb_build_object('name', v_name, 'price', (v_item ->> 'price')::integer));
  end loop;
  if p_min is null or p_max is null or p_min < 100 or p_max < p_min or p_max > 200000 then raise exception 'SPOT_INVALIDE price'; end if;
  if v_count > 0 then
    if p_star is null or p_star < 0 or p_star >= v_count then raise exception 'SPOT_INVALIDE menu'; end if;
    v_dishes := jsonb_build_array(v_clean -> p_star);
    for i in 0 .. v_count - 1 loop
      exit when jsonb_array_length(v_dishes) >= 3;
      if i <> p_star then v_dishes := v_dishes || jsonb_build_array(v_clean -> i); end if;
    end loop;
  end if;
  update public.spots set menu = case when v_count = 0 then null else v_clean end, dishes = v_dishes, price_min = p_min, price_max = p_max
  where id = mine;
end;
$$;

create or replace function public.vendor_save_phone(p_phone text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  mine text := public.vendor_spot_id();
begin
  if coalesce(p_phone, '') <> '' and p_phone !~ '^\+2250[0-9]{9}$' then raise exception 'SPOT_INVALIDE phone'; end if;
  update public.spots set phone = nullif(p_phone, '') where id = mine;
end;
$$;

-- Nom, commune et adresse ne changent qu'après vérification : l'ancienne version reste affichée.
create or replace function public.vendor_request_identity(p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  mine text := public.vendor_spot_id();
  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_commune text := coalesce(p ->> 'commune', '');
  v_address text := btrim(coalesce(p ->> 'address', ''));
  v_landmark text := btrim(coalesce(p ->> 'landmark', ''));
begin
  if char_length(v_name) not between 2 and 60 then raise exception 'SPOT_INVALIDE name'; end if;
  if v_commune not in ('Cocody', 'Yopougon', 'Marcory', 'Plateau', 'Treichville', 'Abobo', 'Koumassi', 'Port-Bouët', 'Attécoubé', 'Adjamé') then
    raise exception 'SPOT_INVALIDE commune';
  end if;
  if char_length(v_address) not between 3 and 120 then raise exception 'SPOT_INVALIDE address'; end if;
  if char_length(v_landmark) > 120 then raise exception 'SPOT_INVALIDE landmark'; end if;
  update public.spots s set pending_identity = case
      when s.name = v_name and s.commune = v_commune and s.address = v_address and s.landmark = v_landmark then null
      else jsonb_build_object('name', v_name, 'commune', v_commune, 'address', v_address, 'landmark', v_landmark) end
  where s.id = mine;
end;
$$;

-- Réservé à l'éditeur SQL et à l'administration : aucun droit pour l'application.
create or replace function public.approve_identity(p_spot text)
returns void language sql security definer set search_path = '' as $$
  update public.spots set
    name = pending_identity ->> 'name', commune = pending_identity ->> 'commune',
    address = pending_identity ->> 'address', landmark = pending_identity ->> 'landmark', pending_identity = null
  where id = p_spot and pending_identity is not null;
$$;
revoke all on function public.approve_identity(text) from public, anon, authenticated;

/* ---------- Réponses aux avis ---------- */
-- Un texte vide retire la réponse.
create or replace function public.vendor_reply(p_review uuid, p_text text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  mine text := public.vendor_spot_id();
  v_text text := btrim(coalesce(p_text, ''));
begin
  if char_length(v_text) > 500 then raise exception 'SPOT_INVALIDE reply'; end if;
  update public.reviews set reply = v_text, replied_at = case when v_text = '' then null else now() end
  where id = p_review and spot_id = mine and status = 'published';
  if not found then raise exception 'Avis introuvable'; end if;
end;
$$;

/* ---------- Lecture publique ---------- */
create or replace function public.spot_replies(p_spot text)
returns table (review_id uuid, mine boolean, reply text)
language sql stable security definer set search_path = '' as $$
  select v.id, coalesce(v.user_id = auth.uid(), false), v.reply
  from public.reviews v
  join public.spots s on s.id = v.spot_id and s.published
  where v.spot_id = p_spot and v.status = 'published' and v.reply <> ''
  limit 200;
$$;

create or replace function public.spot_closures()
returns table (spot_id text, closed_until date)
language sql stable security definer set search_path = '' as $$
  select s.id, s.closed_until from public.spots s
  -- La veille comprise : la soirée annulée ne doit pas reprendre après minuit.
  where s.published and s.closed_until >= (now() at time zone 'utc')::date - 1;
$$;

revoke all on function public.record_event(text, text) from public;
revoke all on function public.spot_replies(text) from public;
revoke all on function public.spot_closures() from public;
grant execute on function public.record_event(text, text) to anon, authenticated;
grant execute on function public.spot_replies(text) to anon, authenticated;
grant execute on function public.spot_closures() to anon, authenticated;

revoke all on function public.vendor_space() from public, anon;
revoke all on function public.vendor_save_hours(jsonb) from public, anon;
revoke all on function public.vendor_close(date) from public, anon;
revoke all on function public.vendor_save_menu(jsonb, integer, integer, integer) from public, anon;
revoke all on function public.vendor_save_phone(text) from public, anon;
revoke all on function public.vendor_request_identity(jsonb) from public, anon;
revoke all on function public.vendor_reply(uuid, text) from public, anon;
grant execute on function public.vendor_space() to authenticated;
grant execute on function public.vendor_save_hours(jsonb) to authenticated;
grant execute on function public.vendor_close(date) to authenticated;
grant execute on function public.vendor_save_menu(jsonb, integer, integer, integer) to authenticated;
grant execute on function public.vendor_save_phone(text) to authenticated;
grant execute on function public.vendor_request_identity(jsonb) to authenticated;
grant execute on function public.vendor_reply(uuid, text) to authenticated;
