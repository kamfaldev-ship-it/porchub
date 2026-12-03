-- PorcHub · étape 6 : administration (pages /admin de la version web).
-- À exécuter après les scripts précédents. Peut être relancé sans risque.
-- Ensuite, pour devenir le premier administrateur : supabase/admin-premier.sql (avec ton numéro).
--
-- Tout passe par des fonctions qui vérifient le rôle de la personne connectée :
--   admin      : tout, y compris l'équipe, les réglages, la suspension et la suppression des comptes
--   moderator  : restaurants, vidéos, avis, signalements, messages « Avertir »
--   reader     : lecture seule, sans numéro de téléphone
-- Chaque action est inscrite dans le journal « admin_log ».

/* ---------- Équipe ---------- */
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('admin', 'moderator', 'reader')),
  -- Alertes du navigateur choisies par chaque membre.
  alerts jsonb not null default '{"spots": true, "videos": true, "reports": true}' check (jsonb_typeof(alerts) = 'object'),
  added_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on table public.admins from anon, authenticated;

create or replace function public.admin_level(p_role text)
returns integer language sql immutable set search_path = '' as $$
  select case p_role when 'admin' then 3 when 'moderator' then 2 when 'reader' then 1 else 0 end;
$$;

-- Rôle de la personne connectée, ou null. Utilisé aussi par les règles du stockage.
create or replace function public.admin_role()
returns text language sql stable security definer set search_path = '' as $$
  select a.role from public.admins a where a.user_id = auth.uid();
$$;

create or replace function public.admin_check(p_min text)
returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if public.admin_level(public.admin_role()) < public.admin_level(p_min) then raise exception 'ADMIN_REFUSE'; end if;
  return auth.uid();
end;
$$;

/* ---------- Journal ---------- */
create table if not exists public.admin_log (
  id bigint generated always as identity primary key,
  admin_id uuid references auth.users (id) on delete set null,
  action text not null,
  target_type text not null default '',
  target_id text not null default '',
  detail text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists admin_log_cible on public.admin_log (target_type, target_id, created_at desc);
alter table public.admin_log enable row level security;
revoke all on table public.admin_log from anon, authenticated;

create or replace function public.admin_note(p_action text, p_type text, p_id text, p_detail text default '')
returns void language sql security definer set search_path = '' as $$
  insert into public.admin_log (admin_id, action, target_type, target_id, detail)
  values (auth.uid(), p_action, p_type, coalesce(p_id, ''), left(coalesce(p_detail, ''), 500));
$$;

/* ---------- Réglages partagés ---------- */
create table if not exists public.admin_settings (
  key text primary key check (key in ('refusal_reasons', 'video_criteria', 'sensitive_words', 'density_min')),
  value jsonb not null
);
alter table public.admin_settings enable row level security;
revoke all on table public.admin_settings from anon, authenticated;
insert into public.admin_settings (key, value) values
  ('refusal_reasons', '["Vidéo trop sombre", "Prix non visibles", "Hors sujet", "Contenu inapproprié", "Doublon"]'),
  ('video_criteria', '["Cadre ok", "Prix visibles"]'),
  ('sensitive_words', '["arnaque", "escroc", "voleur", "menteur", "merde", "connard", "salaud", "salope", "pute", "enculé", "imbécile", "idiot"]'),
  ('density_min', '5')
on conflict (key) do nothing;

create or replace function public.admin_setting(p_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select s.value from public.admin_settings s where s.key = p_key;
$$;

/* ---------- Colonnes ajoutées ---------- */
alter table public.profiles add column if not exists suspended_at timestamptz;
alter table public.profiles add column if not exists suspension text not null default '' check (char_length(suspension) <= 300);
alter table public.spots add column if not exists suspended_at timestamptz;
alter table public.spots add column if not exists admin_note text not null default '' check (char_length(admin_note) <= 1000);
alter table public.reviews add column if not exists moderated_at timestamptz;
alter table public.reviews add column if not exists moderation text not null default '' check (char_length(moderation) <= 300);
alter table public.reports add column if not exists status text not null default 'open';
alter table public.reports drop constraint if exists reports_status_check;
alter table public.reports add constraint reports_status_check check (status in ('open', 'removed', 'warned', 'rejected'));
alter table public.reports add column if not exists handled_at timestamptz;
alter table public.reports add column if not exists handled_by uuid references auth.users (id) on delete set null;

/* ---------- Comptes suspendus : plus aucune écriture publique ---------- */
create or replace function public.guard_suspended()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.profiles p where p.id = auth.uid() and p.suspended_at is not null) then
    raise exception 'Compte suspendu';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_suspended() from public, anon, authenticated;
drop trigger if exists guard_suspended on public.reviews;
create trigger guard_suspended before insert or update on public.reviews for each row execute function public.guard_suspended();
drop trigger if exists guard_suspended on public.reports;
create trigger guard_suspended before insert on public.reports for each row execute function public.guard_suspended();
drop trigger if exists guard_suspended on public.spots;
create trigger guard_suspended before insert or update on public.spots for each row execute function public.guard_suspended();
drop trigger if exists guard_suspended on public.spot_videos;
create trigger guard_suspended before insert on public.spot_videos for each row execute function public.guard_suspended();

/* ---------- Messages « Avertir », lus à la prochaine ouverture ---------- */
create table if not exists public.notices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  message text not null check (char_length(message) between 1 and 500),
  created_at timestamptz not null default now(),
  seen_at timestamptz
);
create index if not exists notices_a_lire on public.notices (user_id) where seen_at is null;
alter table public.notices enable row level security;
revoke all on table public.notices from anon, authenticated;

create or replace function public.my_notices()
returns table (id uuid, message text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select n.id, n.message, n.created_at from public.notices n
  where n.user_id = auth.uid() and n.seen_at is null
  order by n.created_at limit 5;
$$;

create or replace function public.seen_notice(p_id uuid)
returns void language sql security definer set search_path = '' as $$
  update public.notices set seen_at = now() where id = p_id and user_id = auth.uid() and seen_at is null;
$$;

/* ---------- Outils de lecture ---------- */
create or replace function public.admin_name(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(nullif((select p.display_name from public.profiles p where p.id = p_user), ''), 'Utilisateur');
$$;

-- « 07 •• •• 42 18 » : jamais le numéro entier sans raison écrite.
create or replace function public.admin_mask(p_phone text)
returns text language sql immutable set search_path = '' as $$
  select case when coalesce(p_phone, '') ~ '^\+?2250[0-9]{9}$'
    then substr(right(p_phone, 10), 1, 2) || ' •• •• ' || substr(right(p_phone, 10), 7, 2) || ' ' || substr(right(p_phone, 10), 9, 2)
    else '' end;
$$;

create or replace function public.spot_status(s public.spots)
returns text language sql stable set search_path = '' as $$
  select case when s.suspended_at is not null then 'suspended' when s.published then 'active'
    when s.refusal <> '' then 'refused' else 'pending' end;
$$;

-- Un avis à regarder : signalé, ou contenant un mot sensible, et pas encore jugé depuis sa dernière modification.
create or replace function public.review_flags(v public.reviews)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'reports', (select count(*) from public.reports r where r.review_id = v.id and r.status = 'open'),
    'sensitive', exists (
      select 1 from jsonb_array_elements_text(coalesce(public.admin_setting('sensitive_words'), '[]')) w
      where w <> '' and position(lower(w) in lower(v.body)) > 0));
$$;

create or replace function public.review_queued(v public.reviews)
returns boolean language sql stable security definer set search_path = '' as $$
  select v.status = 'published' and (v.moderated_at is null or v.updated_at > v.moderated_at)
    and ((public.review_flags(v) ->> 'reports')::integer > 0 or (public.review_flags(v) ->> 'sensitive')::boolean);
$$;

create or replace function public.admin_todo()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'spots', (select count(*) from public.spots s where s.owner_id is not null and public.spot_status(s) = 'pending'),
    'identities', (select count(*) from public.spots s where s.pending_identity is not null),
    'videos', (select count(*) from public.spot_videos v where v.status = 'pending'),
    'reviews', (select count(*) from public.reviews v where public.review_queued(v)),
    'reports', (select count(*) from public.reports r where r.status = 'open'));
$$;

/* ---------- Session ---------- */
-- null : la personne connectée ne fait pas partie de l'équipe.
create or replace function public.admin_me()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', a.user_id, 'role', a.role, 'name', public.admin_name(a.user_id), 'alerts', a.alerts, 'todo', public.admin_todo())
  from public.admins a where a.user_id = auth.uid();
$$;

create or replace function public.admin_save_alerts(p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.admin_check('reader');
begin
  update public.admins set alerts = jsonb_build_object(
    'spots', coalesce(p -> 'spots' = 'true'::jsonb, false),
    'videos', coalesce(p -> 'videos' = 'true'::jsonb, false),
    'reports', coalesce(p -> 'reports' = 'true'::jsonb, false))
  where user_id = me;
end;
$$;

/* ---------- Tableau de bord ---------- */
create or replace function public.admin_dashboard(p_days integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  n_days integer := case when p_days in (7, 30, 90) then p_days else 7 end;
  since timestamptz;
  today date := (now() at time zone 'utc')::date;
begin
  perform public.admin_check('reader');
  since := now() - n_days * interval '1 day';
  return jsonb_build_object(
    'days', n_days,
    'spots', (select count(*) from public.spots s where s.owner_id is not null),
    'spots_new', (select count(*) from public.spots s where s.owner_id is not null and s.submitted_at > since),
    'active', (select count(*) from public.spots s where s.published),
    'active_new', (select count(*) from public.spots s where s.published and s.published_at > since),
    'users', (select count(*) from auth.users),
    'users_new', (select count(*) from auth.users u where u.created_at > since),
    'users_active', (select count(*) from auth.users u where u.last_sign_in_at > since),
    'videos', (select count(*) from public.spot_videos v join public.spots s on s.id = v.spot_id and s.published where v.status = 'approved'),
    'videos_new', (select count(*) from public.spot_videos v where v.status = 'approved' and v.reviewed_at > since),
    'reviews', (select count(*) from public.reviews v where v.status = 'published'),
    'reviews_new', (select count(*) from public.reviews v where v.status = 'published' and v.created_at > since),
    'contacts', (select coalesce(sum(t.n), 0) from public.spot_stats t where t.kind in ('call', 'route') and t.day > today - n_days),
    'contacts_before', (select coalesce(sum(t.n), 0) from public.spot_stats t where t.kind in ('call', 'route') and t.day > today - n_days * 2 and t.day <= today - n_days),
    'views', (select coalesce(sum(t.n), 0) from public.spot_stats t where t.kind = 'view' and t.day > today - n_days),
    'views_before', (select coalesce(sum(t.n), 0) from public.spot_stats t where t.kind = 'view' and t.day > today - n_days * 2 and t.day <= today - n_days),
    'todo', public.admin_todo(),
    'top', coalesce((
      select jsonb_agg(x order by x.views desc, x.calls desc) from (
        select s.id, s.name,
          coalesce(sum(t.n) filter (where t.kind = 'view'), 0) as views,
          coalesce(sum(t.n) filter (where t.kind = 'call'), 0) as calls
        from public.spots s join public.spot_stats t on t.spot_id = s.id and t.day > today - n_days
        where s.published group by s.id, s.name order by views desc, calls desc limit 5) x), '[]'),
    'latest', coalesce((
      select jsonb_agg(x order by x.at desc) from (
        select * from (
          select 'spot' as kind, s.id, s.name, s.commune, s.submitted_at as at from public.spots s where s.submitted_at is not null
          union all
          select 'user', u.id::text, public.admin_name(u.id), '', u.created_at from auth.users u
        ) y order by y.at desc limit 6) x), '[]'),
    'series', (
      select jsonb_agg(jsonb_build_object(
        'day', d.day,
        'spots', (select count(*) from public.spots s where s.owner_id is not null and (s.submitted_at at time zone 'utc')::date = d.day),
        'users', (select count(*) from auth.users u where (u.created_at at time zone 'utc')::date = d.day)) order by d.day)
      from (select (today - g)::date as day from generate_series(0, n_days - 1) g) d));
end;
$$;

/* ---------- Restaurants ---------- */
create or replace function public.admin_spots()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'utc')::date;
begin
  perform public.admin_check('reader');
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', s.id, 'name', s.name, 'type', s.type, 'commune', s.commune, 'status', public.spot_status(s),
      'is_test', s.is_test, 'owner_id', s.owner_id, 'identity', s.pending_identity is not null,
      'videos', (select count(*) from public.spot_videos v where v.spot_id = s.id and v.status = 'approved'),
      'videos_pending', (select count(*) from public.spot_videos v where v.spot_id = s.id and v.status = 'pending'),
      'rating', coalesce(round((s.base_rating * s.base_reviews + coalesce(r.total, 0)) / nullif(s.base_reviews + coalesce(r.n, 0), 0), 1), 0),
      'reviews', s.base_reviews + coalesce(r.n, 0),
      'views', (select coalesce(sum(t.n), 0) from public.spot_stats t where t.spot_id = s.id and t.kind = 'view' and t.day > today - 7),
      'created_at', coalesce(s.submitted_at, s.published_at), 'submitted_at', s.submitted_at) order by coalesce(s.submitted_at, s.published_at) desc nulls last, s.name)
    from public.spots s
    left join (select v.spot_id, count(*) as n, sum(v.stars) as total from public.reviews v where v.status = 'published' group by v.spot_id) r on r.spot_id = s.id
  ), '[]');
end;
$$;

create or replace function public.admin_spot(p_id text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'utc')::date;
  s public.spots%rowtype;
begin
  perform public.admin_check('reader');
  select * into s from public.spots where id = p_id;
  if not found then return null; end if;
  return jsonb_build_object(
    'id', s.id, 'name', s.name, 'type', s.type, 'commune', s.commune, 'address', s.address, 'landmark', s.landmark,
    'latitude', s.latitude, 'longitude', s.longitude, 'hours', s.hours, 'price_min', s.price_min, 'price_max', s.price_max,
    'dishes', s.dishes, 'status', public.spot_status(s), 'refusal', s.refusal, 'is_test', s.is_test,
    'owner_id', s.owner_id, 'owner_name', case when s.owner_id is null then '' else public.admin_name(s.owner_id) end,
    'has_phone', s.phone is not null or s.owner_id is not null,
    'pending_identity', s.pending_identity, 'admin_note', s.admin_note, 'closed_until', s.closed_until,
    'submitted_at', s.submitted_at, 'published_at', s.published_at, 'suspended_at', s.suspended_at,
    'rating', (select coalesce(round((s.base_rating * s.base_reviews + coalesce(sum(v.stars), 0)) / nullif(s.base_reviews + count(v.id), 0), 1), 0)
               from public.reviews v where v.spot_id = s.id and v.status = 'published'),
    'reviews', s.base_reviews + (select count(*) from public.reviews v where v.spot_id = s.id and v.status = 'published'),
    'stats', (select jsonb_object_agg(k.kind, jsonb_build_object(
        'now', coalesce((select sum(t.n) from public.spot_stats t where t.spot_id = s.id and t.kind = k.kind and t.day > today - 7), 0),
        'before', coalesce((select sum(t.n) from public.spot_stats t where t.spot_id = s.id and t.kind = k.kind and t.day > today - 14 and t.day <= today - 7), 0)))
      from (values ('view'), ('call'), ('route'), ('favorite')) k(kind)),
    'videos', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'path', v.path, 'caption', v.caption, 'duration', v.duration,
        'status', v.status, 'refusal', v.refusal, 'created_at', v.created_at) order by v.position, v.created_at)
      from public.spot_videos v where v.spot_id = s.id), '[]'),
    'log', coalesce((select jsonb_agg(x order by x.at desc) from (
        select * from (
          select l.action as label, l.detail, l.created_at as at from public.admin_log l where l.target_type = 'spot' and l.target_id = s.id
          union all select 'Fiche envoyée', '', s.submitted_at where s.submitted_at is not null
          union all select 'Vidéo envoyée', v.caption, v.created_at from public.spot_videos v where v.spot_id = s.id
        ) y order by y.at desc limit 12) x), '[]'));
end;
$$;

-- `p_seen` : date d'envoi de la version examinée. Si le vendeur a renvoyé sa fiche entre-temps, rien n'est validé.
create or replace function public.admin_validate_spot(p_id text, p_seen timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare
  s public.spots%rowtype;
begin
  perform public.admin_check('moderator');
  select * into s from public.spots where id = p_id for update;
  if not found then raise exception 'Restaurant introuvable'; end if;
  if s.published and s.suspended_at is null then return; end if;
  if s.submitted_at is distinct from p_seen then raise exception 'MODIFIE'; end if;
  update public.spots set published = true, refusal = '', suspended_at = null where id = p_id;
  perform public.admin_note('Restaurant validé', 'spot', p_id);
end;
$$;

create or replace function public.admin_refuse_spot(p_id text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  why text := btrim(coalesce(p_reason, ''));
begin
  perform public.admin_check('moderator');
  if char_length(why) not between 2 and 300 then raise exception 'MOTIF'; end if;
  update public.spots set refusal = why where id = p_id and not published and suspended_at is null;
  if not found then raise exception 'Restaurant introuvable'; end if;
  perform public.admin_note('Restaurant refusé', 'spot', p_id, why);
end;
$$;

-- Le restaurant disparaît de la carte ; le vendeur voit le motif et peut corriger, l'équipe revalide.
create or replace function public.admin_suspend_spot(p_id text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  why text := btrim(coalesce(p_reason, ''));
begin
  perform public.admin_check('moderator');
  if char_length(why) not between 2 and 250 then raise exception 'MOTIF'; end if;
  update public.spots set published = false, suspended_at = now(), refusal = 'Spot suspendu par l’équipe PorcHub : ' || why
  where id = p_id and suspended_at is null;
  if not found then raise exception 'Restaurant introuvable'; end if;
  perform public.admin_note('Restaurant suspendu', 'spot', p_id, why);
end;
$$;

-- Changement de nom, commune ou adresse : `p_seen` est la demande examinée.
create or replace function public.admin_identity(p_id text, p_seen jsonb, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  s public.spots%rowtype;
begin
  perform public.admin_check('moderator');
  select * into s from public.spots where id = p_id for update;
  if s.pending_identity is null then raise exception 'Aucune demande'; end if;
  if s.pending_identity is distinct from p_seen then raise exception 'MODIFIE'; end if;
  if p_accept then
    update public.spots set name = s.pending_identity ->> 'name', commune = s.pending_identity ->> 'commune',
      address = s.pending_identity ->> 'address', landmark = s.pending_identity ->> 'landmark', pending_identity = null
    where id = p_id;
  else
    update public.spots set pending_identity = null where id = p_id;
  end if;
  perform public.admin_note(case when p_accept then 'Changement de nom accepté' else 'Changement de nom refusé' end, 'spot', p_id, s.pending_identity ->> 'name');
end;
$$;

create or replace function public.admin_save_note(p_id text, p_text text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_check('moderator');
  if char_length(coalesce(p_text, '')) > 1000 then raise exception 'NOTE'; end if;
  update public.spots set admin_note = btrim(coalesce(p_text, '')) where id = p_id;
  if not found then raise exception 'Restaurant introuvable'; end if;
end;
$$;

-- Numéro pour WhatsApp : celui de la fiche, sinon celui du compte. La consultation est journalisée.
create or replace function public.admin_spot_phone(p_id text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  found_phone text;
begin
  perform public.admin_check('moderator');
  select coalesce(s.phone, '+' || u.phone) into found_phone
  from public.spots s left join auth.users u on u.id = s.owner_id where s.id = p_id;
  if found_phone is null then raise exception 'Aucun numéro'; end if;
  perform public.admin_note('Vendeur contacté', 'spot', p_id);
  return found_phone;
end;
$$;

/* ---------- Vidéos ---------- */
create or replace function public.admin_videos()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_check('reader');
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', v.id, 'spot_id', s.id, 'spot_name', s.name, 'commune', s.commune, 'spot_status', public.spot_status(s),
      'path', v.path, 'caption', v.caption, 'duration', v.duration, 'created_at', v.created_at,
      'rank', (select count(*) from public.spot_videos w where w.spot_id = v.spot_id and w.created_at <= v.created_at),
      'size', (select (o.metadata ->> 'size')::bigint from storage.objects o where o.bucket_id = 'videos' and o.name = v.path)
    ) order by v.created_at)
    from public.spot_videos v join public.spots s on s.id = v.spot_id
    where v.status = 'pending'), '[]');
end;
$$;

create or replace function public.admin_video_decide(p_id uuid, p_approve boolean, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  why text := btrim(coalesce(p_reason, ''));
  spot text;
begin
  perform public.admin_check('moderator');
  if not p_approve and char_length(why) not between 2 and 300 then raise exception 'MOTIF'; end if;
  update public.spot_videos set status = case when p_approve then 'approved' else 'refused' end,
    refusal = case when p_approve then '' else why end
  where id = p_id and status = 'pending'
  returning spot_id into spot;
  if spot is null then raise exception 'Vidéo introuvable'; end if;
  perform public.admin_note(case when p_approve then 'Vidéo approuvée' else 'Vidéo refusée' end, 'spot', spot, why);
end;
$$;

-- Retire la fiche de la vidéo ; la page efface ensuite le fichier.
create or replace function public.admin_delete_video(p_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  gone public.spot_videos%rowtype;
begin
  perform public.admin_check('moderator');
  delete from public.spot_videos where id = p_id returning * into gone;
  if gone.id is null then raise exception 'Vidéo introuvable'; end if;
  perform public.admin_note('Vidéo supprimée', 'spot', gone.spot_id, gone.caption);
  return gone.path;
end;
$$;

-- L'équipe peut regarder et retirer tous les fichiers vidéo.
drop policy if exists "videos : équipe lecture" on storage.objects;
create policy "videos : équipe lecture" on storage.objects for select to authenticated
  using (bucket_id = 'videos' and public.admin_role() is not null);
drop policy if exists "videos : équipe retrait" on storage.objects;
create policy "videos : équipe retrait" on storage.objects for delete to authenticated
  using (bucket_id = 'videos' and public.admin_level(public.admin_role()) >= 2);

/* ---------- Avis ---------- */
create or replace function public.admin_review_row(v public.reviews)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', v.id, 'spot_id', v.spot_id, 'spot_name', (select s.name from public.spots s where s.id = v.spot_id),
    'author_id', v.user_id, 'author', public.admin_name(v.user_id), 'commune', v.commune,
    'author_since', (select u.created_at from auth.users u where u.id = v.user_id),
    'author_reviews', (select count(*) from public.reviews w where w.user_id = v.user_id),
    'stars', v.stars, 'body', v.body, 'updated_at', v.updated_at, 'status', v.status) || public.review_flags(v);
$$;

create or replace function public.admin_reviews()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_check('reader');
  return coalesce((
    select jsonb_agg(public.admin_review_row(v) order by v.updated_at desc)
    from public.reviews v where public.review_queued(v)), '[]');
end;
$$;

create or replace function public.admin_review_decide(p_id uuid, p_keep boolean, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  why text := btrim(coalesce(p_reason, ''));
  spot text;
begin
  perform public.admin_check('moderator');
  if not p_keep and char_length(why) not between 2 and 300 then raise exception 'MOTIF'; end if;
  update public.reviews set moderated_at = now(), status = case when p_keep then status else 'hidden' end,
    moderation = case when p_keep then moderation else why end
  where id = p_id returning spot_id into spot;
  if spot is null then raise exception 'Avis introuvable'; end if;
  update public.reports set status = case when p_keep then 'rejected' else 'removed' end, handled_at = now(), handled_by = auth.uid()
  where review_id = p_id and status = 'open';
  perform public.admin_note(case when p_keep then 'Avis gardé' else 'Avis masqué' end, 'review', p_id::text, why);
end;
$$;

create or replace function public.admin_delete_review(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  spot text;
begin
  perform public.admin_check('moderator');
  update public.reports set status = 'removed', handled_at = now(), handled_by = auth.uid() where review_id = p_id and status = 'open';
  delete from public.reviews where id = p_id returning spot_id into spot;
  if spot is null then raise exception 'Avis introuvable'; end if;
  perform public.admin_note('Avis supprimé', 'review', p_id::text, spot);
end;
$$;

/* ---------- Signalements ---------- */
create or replace function public.admin_reports()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_check('reader');
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', r.id, 'reason', r.reason, 'created_at', r.created_at, 'status', r.status,
      'spot_id', r.spot_id, 'spot_name', s.name,
      'reporter', case when r.reporter_id is null then '' else public.admin_name(r.reporter_id) end,
      'reporter_vendor', exists (select 1 from public.spots o where o.owner_id = r.reporter_id),
      'review_id', r.review_id, 'review_text', coalesce(r.review_text, ''),
      'review_author', case when v.id is null then '' else public.admin_name(v.user_id) end,
      'review_stars', v.stars, 'review_status', v.status
    ) order by r.created_at desc)
    from public.reports r join public.spots s on s.id = r.spot_id left join public.reviews v on v.id = r.review_id
    where r.status = 'open'), '[]');
end;
$$;

-- remove : masque l'avis, ou suspend le restaurant ; warn : envoie un message à l'auteur ; reject : rien n'est retiré.
create or replace function public.admin_report_decide(p_id bigint, p_action text, p_message text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.reports%rowtype;
  author uuid;
  msg text := btrim(coalesce(p_message, ''));
begin
  perform public.admin_check('moderator');
  select * into r from public.reports where id = p_id and status = 'open' for update;
  if not found then raise exception 'Signalement introuvable'; end if;
  if p_action = 'remove' then
    if r.review_id is not null then
      update public.reviews set status = 'hidden', moderated_at = now(), moderation = 'Signalement : ' || r.reason where id = r.review_id;
    else
      update public.spots set published = false, suspended_at = now(), refusal = 'Spot suspendu par l’équipe PorcHub : ' || r.reason
      where id = r.spot_id and suspended_at is null;
    end if;
  elsif p_action = 'warn' then
    if char_length(msg) not between 2 and 500 then raise exception 'MOTIF'; end if;
    author := coalesce((select v.user_id from public.reviews v where v.id = r.review_id), (select s.owner_id from public.spots s where s.id = r.spot_id and r.review_id is null));
    if author is null then raise exception 'Auteur introuvable'; end if;
    insert into public.notices (user_id, message) values (author, msg);
  elsif p_action <> 'reject' then
    raise exception 'ACTION';
  end if;
  update public.reports set status = case p_action when 'remove' then 'removed' when 'warn' then 'warned' else 'rejected' end,
    handled_at = now(), handled_by = auth.uid()
  where id = p_id;
  -- Les autres signalements du même avis sont réglés en même temps quand il est retiré.
  if p_action = 'remove' and r.review_id is not null then
    update public.reports set status = 'removed', handled_at = now(), handled_by = auth.uid() where review_id = r.review_id and status = 'open';
  end if;
  perform public.admin_note(case p_action when 'remove' then 'Contenu retiré' when 'warn' then 'Auteur averti' else 'Signalement rejeté' end,
    'spot', r.spot_id, r.reason);
end;
$$;

/* ---------- Utilisateurs ---------- */
create or replace function public.admin_users()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_check('reader');
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', u.id, 'name', public.admin_name(u.id), 'phone', public.admin_mask(u.phone),
      'commune', coalesce((select v.commune from public.reviews v where v.user_id = u.id and v.commune <> '' order by v.updated_at desc limit 1),
                          (select s.commune from public.spots s where s.owner_id = u.id), ''),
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
                        (select s.commune from public.spots s where s.owner_id = u.id), ''),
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
    'spot', (select jsonb_build_object('id', s.id, 'name', s.name) from public.spots s where s.owner_id = u.id),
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

create or replace function public.admin_reveal_phone(p_id uuid, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  why text := btrim(coalesce(p_reason, ''));
  found_phone text;
begin
  perform public.admin_check('moderator');
  if char_length(why) not between 5 and 200 then raise exception 'MOTIF'; end if;
  select u.phone into found_phone from auth.users u where u.id = p_id;
  if found_phone is null then raise exception 'Utilisateur introuvable'; end if;
  perform public.admin_note('Numéro consulté', 'user', p_id::text, why);
  return '+' || ltrim(found_phone, '+');
end;
$$;

create or replace function public.admin_warn(p_id uuid, p_message text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  msg text := btrim(coalesce(p_message, ''));
begin
  perform public.admin_check('moderator');
  if char_length(msg) not between 2 and 500 then raise exception 'MOTIF'; end if;
  if not exists (select 1 from auth.users u where u.id = p_id) then raise exception 'Utilisateur introuvable'; end if;
  insert into public.notices (user_id, message) values (p_id, msg);
  perform public.admin_note('Averti', 'user', p_id::text, msg);
end;
$$;

-- Les membres de l'équipe ne se suspendent ni ne se suppriment entre eux : il faut d'abord les retirer de l'équipe.
create or replace function public.admin_target(p_id uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if p_id = auth.uid() or exists (select 1 from public.admins a where a.user_id = p_id) then raise exception 'EQUIPE'; end if;
  if not exists (select 1 from auth.users u where u.id = p_id) then raise exception 'Utilisateur introuvable'; end if;
end;
$$;

create or replace function public.admin_suspend_user(p_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  why text := btrim(coalesce(p_reason, ''));
begin
  perform public.admin_check('admin');
  perform public.admin_target(p_id);
  if char_length(why) not between 2 and 300 then raise exception 'MOTIF'; end if;
  update public.profiles set suspended_at = now(), suspension = why where id = p_id;
  perform public.admin_note('Compte suspendu', 'user', p_id::text, why);
end;
$$;

create or replace function public.admin_unsuspend_user(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_check('admin');
  update public.profiles set suspended_at = null, suspension = '' where id = p_id;
  perform public.admin_note('Compte réactivé', 'user', p_id::text);
end;
$$;

-- La page retire d'abord les fichiers vidéo de la personne (règle « équipe retrait »).
create or replace function public.admin_delete_user(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  who text := public.admin_name(p_id);
begin
  perform public.admin_check('admin');
  perform public.admin_target(p_id);
  delete from auth.users where id = p_id;
  perform public.admin_note('Compte supprimé', 'user', p_id::text, who);
end;
$$;

/* ---------- Communes ---------- */
create or replace function public.admin_communes()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'utc')::date;
begin
  perform public.admin_check('reader');
  return jsonb_build_object(
    'density_min', coalesce((public.admin_setting('density_min') #>> '{}')::integer, 5),
    'rows', (select jsonb_agg(jsonb_build_object(
        'commune', c.name,
        'spots', (select count(*) from public.spots s where s.commune = c.name and s.published),
        'real', (select count(*) from public.spots s where s.commune = c.name and s.published and not s.is_test),
        'pending', (select count(*) from public.spots s where s.commune = c.name and s.owner_id is not null and public.spot_status(s) = 'pending'),
        'views', (select coalesce(sum(t.n), 0) from public.spot_stats t join public.spots s on s.id = t.spot_id
                  where s.commune = c.name and t.kind = 'view' and t.day > today - 7)))
      from unnest(array['Cocody', 'Yopougon', 'Marcory', 'Plateau', 'Treichville', 'Abobo', 'Koumassi', 'Port-Bouët', 'Attécoubé', 'Adjamé']) c(name)));
end;
$$;

/* ---------- Paramètres ---------- */
create or replace function public.admin_settings_read()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_check('reader');
  return jsonb_build_object(
    'settings', (select jsonb_object_agg(s.key, s.value) from public.admin_settings s),
    'team', coalesce((select jsonb_agg(jsonb_build_object(
        'id', a.user_id, 'name', public.admin_name(a.user_id), 'role', a.role,
        'phone', case when public.admin_role() = 'admin' then '+' || ltrim(u.phone, '+') else public.admin_mask(u.phone) end,
        'last_seen', u.last_sign_in_at) order by a.added_at)
      from public.admins a join auth.users u on u.id = a.user_id), '[]'));
end;
$$;

create or replace function public.admin_save_setting(p_key text, p_value jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_check('admin');
  if p_key = 'density_min' then
    if jsonb_typeof(p_value) <> 'number' or (p_value #>> '{}')::numeric not between 1 and 50 then raise exception 'REGLAGE'; end if;
  elsif p_key in ('refusal_reasons', 'video_criteria', 'sensitive_words') then
    if jsonb_typeof(p_value) <> 'array' or jsonb_array_length(p_value) > 40
      or exists (select 1 from jsonb_array_elements(p_value) e where jsonb_typeof(e) <> 'string' or char_length(btrim(e #>> '{}')) not between 2 and 60) then
      raise exception 'REGLAGE';
    end if;
  else
    raise exception 'REGLAGE';
  end if;
  update public.admin_settings set value = p_value where key = p_key;
  perform public.admin_note('Réglage modifié', 'settings', p_key);
end;
$$;

-- Le numéro doit déjà avoir un compte PorcHub (« 07… » ou « +2250… »).
create or replace function public.admin_invite(p_phone text, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  who uuid;
begin
  perform public.admin_check('admin');
  if p_role not in ('admin', 'moderator', 'reader') then raise exception 'ROLE'; end if;
  if digits ~ '^0[0-9]{9}$' then digits := '225' || digits; end if;
  if digits !~ '^2250[0-9]{9}$' then raise exception 'NUMERO'; end if;
  select u.id into who from auth.users u where ltrim(u.phone, '+') = digits;
  if who is null then raise exception 'INCONNU'; end if;
  insert into public.admins (user_id, role) values (who, p_role) on conflict (user_id) do update set role = excluded.role;
  perform public.admin_note('Membre ajouté', 'user', who::text, p_role);
end;
$$;

-- On ne se retire ni ne se rétrograde soi-même : l'équipe garde toujours un administrateur.
create or replace function public.admin_set_role(p_id uuid, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_check('admin');
  if p_id = auth.uid() then raise exception 'SOI'; end if;
  if p_role is null then
    delete from public.admins where user_id = p_id;
  elsif p_role in ('admin', 'moderator', 'reader') then
    update public.admins set role = p_role where user_id = p_id;
  else
    raise exception 'ROLE';
  end if;
  if not found then raise exception 'Membre introuvable'; end if;
  perform public.admin_note(case when p_role is null then 'Membre retiré' else 'Rôle modifié' end, 'user', p_id::text, coalesce(p_role, ''));
end;
$$;

/* ---------- Recherche globale ---------- */
create or replace function public.admin_search(p_q text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  q text := '%' || replace(replace(replace(lower(btrim(coalesce(p_q, ''))), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  perform public.admin_check('reader');
  if char_length(btrim(coalesce(p_q, ''))) < 2 then return '{"spots": [], "users": [], "reviews": []}'; end if;
  return jsonb_build_object(
    'spots', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'commune', s.commune))
      from (select * from public.spots s where lower(s.name) like q or lower(s.commune) like q order by s.name limit 5) s), '[]'),
    'users', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.display_name))
      from (select * from public.profiles p where lower(p.display_name) like q order by p.display_name limit 5) p), '[]'),
    'reviews', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'author_id', v.user_id, 'author', public.admin_name(v.user_id), 'spot_id', v.spot_id, 'body', left(v.body, 80)))
      from (select * from public.reviews v where lower(v.body) like q order by v.updated_at desc limit 5) v), '[]'));
end;
$$;

/* ---------- Droits ---------- */
-- Outils internes : aucun droit direct.
revoke all on function public.admin_level(text) from public, anon, authenticated;
revoke all on function public.admin_check(text) from public, anon, authenticated;
revoke all on function public.admin_note(text, text, text, text) from public, anon, authenticated;
revoke all on function public.admin_setting(text) from public, anon, authenticated;
revoke all on function public.admin_name(uuid) from public, anon, authenticated;
revoke all on function public.admin_mask(text) from public, anon, authenticated;
revoke all on function public.spot_status(public.spots) from public, anon, authenticated;
revoke all on function public.review_flags(public.reviews) from public, anon, authenticated;
revoke all on function public.review_queued(public.reviews) from public, anon, authenticated;
revoke all on function public.admin_todo() from public, anon, authenticated;
revoke all on function public.admin_review_row(public.reviews) from public, anon, authenticated;
revoke all on function public.admin_target(uuid) from public, anon, authenticated;
-- Les règles du stockage en ont besoin ; ne révèle que son propre rôle.
revoke all on function public.admin_role() from public, anon;
grant execute on function public.admin_role() to authenticated;
-- admin_level est utilisée par la règle de retrait du stockage.
grant execute on function public.admin_level(text) to authenticated;

revoke all on function public.my_notices() from public, anon;
revoke all on function public.seen_notice(uuid) from public, anon;
grant execute on function public.my_notices() to authenticated;
grant execute on function public.seen_notice(uuid) to authenticated;

do $$
declare
  f text;
begin
  -- Fonctions de la page d'administration : un compte est nécessaire, chacune vérifie ensuite le rôle.
  foreach f in array array[
    'admin_me()', 'admin_save_alerts(jsonb)', 'admin_dashboard(integer)', 'admin_spots()', 'admin_spot(text)',
    'admin_validate_spot(text, timestamptz)', 'admin_refuse_spot(text, text)', 'admin_suspend_spot(text, text)',
    'admin_identity(text, jsonb, boolean)', 'admin_save_note(text, text)', 'admin_spot_phone(text)',
    'admin_videos()', 'admin_video_decide(uuid, boolean, text)', 'admin_delete_video(uuid)',
    'admin_reviews()', 'admin_review_decide(uuid, boolean, text)', 'admin_delete_review(uuid)',
    'admin_reports()', 'admin_report_decide(bigint, text, text)',
    'admin_users()', 'admin_user(uuid)', 'admin_reveal_phone(uuid, text)', 'admin_warn(uuid, text)',
    'admin_suspend_user(uuid, text)', 'admin_unsuspend_user(uuid)', 'admin_delete_user(uuid)',
    'admin_communes()', 'admin_settings_read()', 'admin_save_setting(text, jsonb)', 'admin_invite(text, text)',
    'admin_set_role(uuid, text)', 'admin_search(text)']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
