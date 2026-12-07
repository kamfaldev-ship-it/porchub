-- PorcHub · notifications push (le téléphone est prévenu même application fermée).
-- Chaîne : un événement (nouvel avis, vidéo publiée…) → une ligne dans `push_outbox` → la fonction Edge `push`
-- l'envoie par le service d'Expo vers les téléphones enregistrés dans `push_tokens`.
-- Les jetons d'appareil sont privés : on ne les lit ni ne les écrit directement, seulement par les deux fonctions ci-dessous.
-- Peut être relancé sans risque.

create table if not exists public.push_tokens (
  token text primary key check (char_length(token) between 20 and 200),
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text not null default '' check (platform in ('', 'ios', 'android')),
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_par_personne on public.push_tokens (user_id);

create table if not exists public.push_outbox (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) <= 100),
  body text not null default '' check (char_length(body) <= 200),
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists push_outbox_a_envoyer on public.push_outbox (id) where sent_at is null;

-- Adresse de la fonction et mot de passe d'appel : posés à la main une fois (voir JOURNAL.md), jamais lisibles par l'app.
create table if not exists public.push_settings (key text primary key, value text not null);

alter table public.push_tokens enable row level security;
alter table public.push_outbox enable row level security;
alter table public.push_settings enable row level security;
revoke all on table public.push_tokens, public.push_outbox, public.push_settings from anon, authenticated;
-- Seule la fonction serveur (clé de service) lit la file et efface les jetons périmés.
grant select, delete on table public.push_tokens to service_role;
grant select, update on table public.push_outbox to service_role;
grant select on table public.push_settings to service_role;

/* ---------- Enregistrer / retirer le téléphone ---------- */
create or replace function public.register_push_token(p_token text, p_platform text default '')
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'NON_CONNECTE'; end if;
  insert into public.push_tokens (token, user_id, platform, updated_at)
  values (p_token, auth.uid(), coalesce(p_platform, ''), now())
  -- Même téléphone, autre compte : le jeton passe au compte qui vient de se connecter.
  on conflict (token) do update set user_id = auth.uid(), platform = excluded.platform, updated_at = now();
end $$;

create or replace function public.unregister_push_token(p_token text)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.push_tokens where token = p_token and user_id = auth.uid();
end $$;

revoke all on function public.register_push_token(text, text), public.unregister_push_token(text) from public, anon;
grant execute on function public.register_push_token(text, text), public.unregister_push_token(text) to authenticated;

/* ---------- File d'envoi ---------- */
-- Rien n'est mis en file pour quelqu'un qui n'a aucun téléphone enregistré.
create or replace function public.push_enqueue(p_user uuid, p_title text, p_body text, p_data jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_user is null or not exists (select 1 from public.push_tokens where user_id = p_user) then return; end if;
  insert into public.push_outbox (user_id, title, body, data) values (p_user, left(p_title, 100), left(coalesce(p_body, ''), 200), coalesce(p_data, '{}'::jsonb));
end $$;
revoke all on function public.push_enqueue(uuid, text, text, jsonb) from public, anon, authenticated;

-- Réveille la fonction Edge à chaque ligne ajoutée. Sans pg_net ou sans réglage, rien ne casse : la ligne reste en file
-- et part au prochain réveil (la fonction vide toute la file, pas seulement la dernière ligne).
create or replace function public.push_dispatch() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_url text; v_secret text;
begin
  select value into v_url from public.push_settings where key = 'url';
  select value into v_secret from public.push_settings where key = 'secret';
  if v_url is null or v_secret is null then return null; end if;
  begin
    execute 'select net.http_post(url := $1, headers := jsonb_build_object(''content-type'', ''application/json'', ''x-push-secret'', $2), body := $3)'
      using v_url, v_secret, jsonb_build_object('id', new.id);
  exception when others then null;
  end;
  return null;
end $$;
revoke all on function public.push_dispatch() from public, anon, authenticated;
drop trigger if exists push_outbox_reveil on public.push_outbox;
create trigger push_outbox_reveil after insert on public.push_outbox for each row execute function public.push_dispatch();

/* ---------- Les événements ---------- */
-- Nouvel avis publié → le vendeur du spot.
create or replace function public.push_sur_avis() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_owner uuid; v_who text;
begin
  if new.status <> 'published' then return null; end if;
  select owner_id into v_owner from public.spots where id = new.spot_id;
  if v_owner is null or v_owner = new.user_id then return null; end if;
  select coalesce(nullif(display_name, ''), 'Un client') into v_who from public.profiles where id = new.user_id;
  perform public.push_enqueue(v_owner,
    'Nouvel avis ' || new.stars || case when new.stars > 1 then ' étoiles' else ' étoile' end,
    case when new.body <> '' then v_who || ' : ' || left(new.body, 120) else 'De ' || coalesce(v_who, 'un client') end,
    jsonb_build_object('kind', 'reviews', 'id', new.id::text));
  return null;
end $$;
drop trigger if exists push_avis on public.reviews;
create trigger push_avis after insert on public.reviews for each row execute function public.push_sur_avis();

-- Réponse du vendeur → l'auteur de l'avis.
create or replace function public.push_sur_reponse() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  if new.reply = '' or new.reply is not distinct from old.reply then return null; end if;
  select name into v_name from public.spots where id = new.spot_id;
  perform public.push_enqueue(new.user_id, 'Réponse à ton avis', coalesce(v_name, 'Un vendeur') || ' t’a répondu.',
    jsonb_build_object('kind', 'reply', 'id', new.spot_id));
  return null;
end $$;
drop trigger if exists push_reponse on public.reviews;
create trigger push_reponse after update of reply on public.reviews for each row execute function public.push_sur_reponse();

-- Vidéo publiée ou refusée → son vendeur.
create or replace function public.push_sur_video() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = old.status or new.status = 'pending' then return null; end if;
  perform public.push_enqueue(new.owner_id,
    case when new.status = 'approved' then 'Ta vidéo est publiée' else 'Une vidéo n’est pas passée' end,
    case when new.status = 'approved' then coalesce(nullif(new.caption, ''), 'Elle est prête sur ta fiche.') else coalesce(nullif(new.refusal, ''), 'Ouvre-la pour en savoir plus.') end,
    jsonb_build_object('kind', 'video', 'id', new.id::text));
  return null;
end $$;
drop trigger if exists push_video on public.spot_videos;
create trigger push_video after update of status on public.spot_videos for each row execute function public.push_sur_video();

-- Spot mis en ligne, ou à corriger → son vendeur.
create or replace function public.push_sur_spot() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.owner_id is null then return null; end if;
  if new.published and not old.published then
    perform public.push_enqueue(new.owner_id, 'Ton spot est en ligne', 'Les clients le voient sur la carte.', jsonb_build_object('kind', 'spot', 'id', new.id));
  elsif not new.published and new.refusal <> '' and new.refusal is distinct from old.refusal then
    perform public.push_enqueue(new.owner_id, 'Ton spot est à corriger', new.refusal, jsonb_build_object('kind', 'spot', 'id', new.id));
  end if;
  return null;
end $$;
drop trigger if exists push_spot on public.spots;
create trigger push_spot after update of published, refusal on public.spots for each row execute function public.push_sur_spot();
