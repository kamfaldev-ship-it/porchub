-- PorcHub · plusieurs spots par compte vendeur (17 décembre 2026).
-- Un restaurateur gère jusqu'à 5 spots depuis le même compte. Le serveur retient le « spot actif » du compte
-- (profiles.active_spot) : toutes les fonctions du vendeur travaillent sur lui, l'application change de spot avec
-- vendor_switch_spot. Sans spot actif valable, on prend le plus ancien. Peut être relancé sans risque.

alter table public.profiles add column if not exists active_spot text;
revoke update (active_spot) on table public.profiles from authenticated;

-- Fin de la règle « un seul spot par compte ».
drop index if exists public.spots_un_par_compte;
create index if not exists spots_par_compte on public.spots (owner_id) where owner_id is not null;

-- Le spot actif du compte connecté (et jamais celui d'un autre).
create or replace function public.current_spot_id()
returns text language sql stable security definer set search_path = '' as $$
  select s.id from public.spots s
  where s.owner_id = auth.uid()
  order by coalesce(s.id = (select p.active_spot from public.profiles p where p.id = auth.uid()), false) desc,
    s.submitted_at nulls last, s.id
  limit 1;
$$;
revoke all on function public.current_spot_id() from public, anon;
grant execute on function public.current_spot_id() to authenticated;

create or replace function public.my_spot()
returns table (
  id text, name text, type text, commune text, address text, landmark text, phone text, hours jsonb,
  dine_in boolean, takeaway boolean, delivery boolean, price_min integer, price_max integer, dishes jsonb,
  latitude double precision, longitude double precision, published boolean, refusal text
)
language sql stable security definer set search_path = '' as $$
  select s.id, s.name, s.type, s.commune, s.address, s.landmark, s.phone, s.hours, s.dine_in, s.takeaway, s.delivery,
    s.price_min, s.price_max, s.dishes, s.latitude, s.longitude, s.published, s.refusal
  from public.spots s
  where s.id = public.current_spot_id();
$$;

-- Tous les spots du compte, le spot actif en premier.
create or replace function public.my_spots()
returns table (id text, name text, commune text, published boolean, refusal text, active boolean)
language sql stable security definer set search_path = '' as $$
  select s.id, s.name, s.commune, s.published, s.refusal, s.id = public.current_spot_id()
  from public.spots s
  where s.owner_id = auth.uid()
  order by s.id = public.current_spot_id() desc, s.submitted_at nulls last, s.id;
$$;

create or replace function public.vendor_switch_spot(p_id text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if not exists (select 1 from public.spots s where s.id = p_id and s.owner_id = auth.uid()) then raise exception 'Spot introuvable'; end if;
  update public.profiles set active_spot = p_id where id = auth.uid();
end;
$$;

revoke all on function public.my_spots() from public, anon;
revoke all on function public.vendor_switch_spot(text) from public, anon;
grant execute on function public.my_spots() to authenticated;
grant execute on function public.vendor_switch_spot(text) to authenticated;

/* ---------- Envoi d'un spot : le spot actif, ou un nouveau avec p.new = true ---------- */
-- submit_spot a déjà été corrigée sur place par plusieurs migrations : on modifie la définition en vigueur.
do $$
declare
  v_def text := pg_get_functiondef('public.submit_spot(jsonb)'::regprocedure);
  v_find text := $q$  select * into mine from public.spots s where s.owner_id = uid;
  if found then$q$;
  v_end text := $q$  return v_id;
end;$q$;
begin
  if position('v_new' in v_def) > 0 then return; end if;
  if position(v_find in v_def) = 0 or position(v_end in v_def) = 0 or position('  v_day jsonb;' in v_def) = 0 then
    raise exception 'submit_spot : points d''insertion introuvables';
  end if;
  v_def := replace(v_def, '  v_day jsonb;', E'  v_day jsonb;\n  v_new boolean;');
  v_def := replace(v_def, v_find, $q$  v_new := coalesce(p ->> 'new', '') = 'true';
  if v_new then
    if (select count(*) from public.spots s where s.owner_id = uid) >= 5 then raise exception 'Trop de spots'; end if;
  else
    select * into mine from public.spots s where s.id = public.current_spot_id();
  end if;
  if not v_new and found then$q$);
  v_def := replace(v_def, v_end, $q$  update public.profiles set active_spot = v_id where id = uid;
  return v_id;
end;$q$);
  execute v_def;
end $$;
revoke all on function public.submit_spot(jsonb) from public, anon;
grant execute on function public.submit_spot(jsonb) to authenticated;

/* ---------- Espace vendeur : le spot actif ---------- */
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
  where s.id = public.current_spot_id();
$$;

create or replace function public.vendor_spot_id()
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  found_id text;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select s.id into found_id from public.spots s where s.id = public.current_spot_id() and s.published;
  if found_id is null then raise exception 'Spot pas encore en ligne'; end if;
  return found_id;
end;
$$;
revoke all on function public.vendor_spot_id() from public, anon, authenticated;

/* ---------- Vidéos : le spot actif, et un quota de fichiers pour tous les spots ---------- */
create or replace function public.can_upload_video(p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null
    and p_path ~ ('^' || auth.uid()::text || '/[a-z0-9-]{1,60}\.(mp4|mov)$')
    and exists (select 1 from public.spots s where s.owner_id = auth.uid())
    and not exists (select 1 from public.spot_videos v where v.path = p_path)
    and (select count(*) from storage.objects o where o.bucket_id = 'videos' and o.name like auth.uid()::text || '/%') < 40;
$$;

create or replace function public.vendor_add_video(p_path text, p_caption text, p_duration integer, p_size bigint default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  mine text;
  new_id uuid;
  in_r2 boolean := coalesce((select f.enabled from public.server_flags f where f.key = 'videos_r2'), false);
begin
  if uid is null then raise exception 'Connexion requise'; end if;
  mine := public.current_spot_id();
  if mine is null then raise exception 'Aucun spot'; end if;
  if coalesce(p_path, '') !~ ('^' || uid::text || '/[a-z0-9-]{1,60}\.(mp4|mov)$')
    or (not in_r2 and not exists (select 1 from storage.objects o where o.bucket_id = 'videos' and o.name = p_path)) then
    raise exception 'VIDEO_INVALIDE file';
  end if;
  if p_duration is null or p_duration not between 1 and 31 then raise exception 'VIDEO_INVALIDE duration'; end if;
  if char_length(btrim(coalesce(p_caption, ''))) > 100 then raise exception 'VIDEO_INVALIDE caption'; end if;
  if (select count(*) from public.spot_videos v where v.spot_id = mine and v.status <> 'refused') >= 6 then raise exception 'Trop de vidéos'; end if;
  insert into public.spot_videos (spot_id, owner_id, path, caption, duration, position, r2, size)
  values (mine, uid, p_path, btrim(coalesce(p_caption, '')), p_duration,
    (select coalesce(max(v.position), -1) + 1 from public.spot_videos v where v.spot_id = mine),
    in_r2, case when p_size between 1 and 20971520 then p_size end)
  returning id into new_id;
  return new_id;
end;
$$;
revoke all on function public.vendor_add_video(text, text, integer, bigint) from public, anon;
grant execute on function public.vendor_add_video(text, text, integer, bigint) to authenticated;

create or replace function public.vendor_videos()
returns table (id uuid, path text, caption text, duration integer, status text, refusal text, created_at timestamptz, reviewed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select v.id, v.path, v.caption, v.duration, v.status, v.refusal, v.created_at, v.reviewed_at
  from public.spot_videos v where v.owner_id = auth.uid() and v.spot_id = public.current_spot_id()
  order by v.position, v.created_at;
$$;

/* ---------- Équipe : un utilisateur peut avoir plusieurs spots ---------- */
create or replace function public.admin_users()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_check('reader');
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', u.id, 'name', public.admin_name(u.id), 'phone', public.admin_mask(u.phone),
      'commune', coalesce((select v.commune from public.reviews v where v.user_id = u.id and v.commune <> '' order by v.updated_at desc limit 1),
                          (select s.commune from public.spots s where s.owner_id = u.id order by s.submitted_at nulls last limit 1), ''),
      'created_at', u.created_at, 'last_seen', u.last_sign_in_at,
      'reviews', (select count(*) from public.reviews v where v.user_id = u.id),
      'suspended', p.suspended_at is not null,
      'vendor', exists (select 1 from public.spots s where s.owner_id = u.id),
      'team', exists (select 1 from public.admins a where a.user_id = u.id)
    ) order by u.created_at desc)
    from auth.users u left join public.profiles p on p.id = u.id), '[]');
end;
$$;

create or replace function public.admin_user(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  u auth.users%rowtype;
  since timestamptz := now() - interval '30 days';
begin
  perform public.admin_check('reader');
  select * into u from auth.users where id = p_id;
  if not found then return null; end if;
  return jsonb_build_object(
    'id', u.id, 'name', public.admin_name(u.id), 'phone', public.admin_mask(u.phone),
    'created_at', u.created_at, 'last_seen', u.last_sign_in_at,
    'commune', coalesce((select v.commune from public.reviews v where v.user_id = u.id and v.commune <> '' order by v.updated_at desc limit 1),
                        (select s.commune from public.spots s where s.owner_id = u.id order by s.submitted_at nulls last limit 1), ''),
    'suspended', (select p.suspended_at is not null from public.profiles p where p.id = u.id),
    'suspension', (select p.suspension from public.profiles p where p.id = u.id),
    'team', (select a.role from public.admins a where a.user_id = u.id),
    'reviews', (select count(*) from public.reviews v where v.user_id = u.id),
    'reviews_new', (select count(*) from public.reviews v where v.user_id = u.id and v.created_at > since),
    'favorites', coalesce((select count(distinct e.value) from public.libraries l, jsonb_array_elements(l.lists) li,
                   jsonb_array_elements_text(case when jsonb_typeof(li -> 'spotIds') = 'array' then li -> 'spotIds' else '[]' end) e(value)
                   where l.user_id = u.id), 0),
    'reports_received', (select count(*) from public.reports r join public.reviews v on v.id = r.review_id where v.user_id = u.id)
                      + (select count(*) from public.reports r join public.spots s on s.id = r.spot_id where r.review_id is null and s.owner_id = u.id),
    'spot', (select jsonb_build_object('id', s.id, 'name', s.name) from public.spots s where s.owner_id = u.id order by s.submitted_at nulls last limit 1),
    'spots', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name) order by s.submitted_at nulls last) from public.spots s where s.owner_id = u.id), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(x order by x.at desc) from (
        select * from (
          select 'Avis ' || v.stars || ' étoile' || case when v.stars > 1 then 's' else '' end || ' sur ' || s.name as label, v.updated_at as at
          from public.reviews v join public.spots s on s.id = v.spot_id where v.user_id = u.id
          union all select 'Fiche restaurant envoyée : ' || s.name, s.submitted_at from public.spots s where s.owner_id = u.id and s.submitted_at is not null
          union all select l.action || case when l.detail <> '' then ' : ' || l.detail else '' end, l.created_at
            from public.admin_log l where l.target_type = 'user' and l.target_id = u.id::text and l.action <> 'Numéro consulté'
          union all select 'Dernière connexion', u.last_sign_in_at where u.last_sign_in_at is not null
          union all select 'Inscription', u.created_at
        ) y order by y.at desc limit 15) x), '[]'));
end;
$$;
