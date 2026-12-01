-- PorcHub · étape 5 : vidéos des spots (stockage Supabase pour les essais ; Cloudflare R2 prévu avant le lancement).
-- À exécuter après le script de gestion. Peut être relancé sans risque.
--
-- Modération (Table Editor, table « spot_videos ») :
--   pour regarder la vidéo : Storage → videos → dossier du vendeur
--   accepter : passer « status » à approved
--   refuser  : passer « status » à refused et écrire la raison dans « refusal »

-- Dossier privé : 20 Mo par fichier, vidéos seulement.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('videos', 'videos', false, 20971520, array['video/mp4', 'video/quicktime'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.spot_videos (
  id uuid primary key default gen_random_uuid(),
  spot_id text not null references public.spots (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  path text not null unique,
  caption text not null default '' check (char_length(caption) <= 100),
  duration integer not null check (duration between 1 and 31),
  status text not null default 'pending' check (status in ('pending', 'approved', 'refused')),
  refusal text not null default '' check (char_length(refusal) <= 300),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists spot_videos_par_spot on public.spot_videos (spot_id, position);
alter table public.spot_videos enable row level security;
-- Aucun accès direct : tout passe par les fonctions ci-dessous.
revoke all on table public.spot_videos from anon, authenticated;

create or replace function public.stamp_video_review()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status <> old.status then new.reviewed_at := now(); end if;
  return new;
end;
$$;
revoke all on function public.stamp_video_review() from public, anon, authenticated;
drop trigger if exists stamp_video_review on public.spot_videos;
create trigger stamp_video_review before update of status on public.spot_videos for each row execute function public.stamp_video_review();

/* ---------- Règles du dossier de stockage ---------- */
-- Un fichier est lisible par tous seulement quand sa vidéo est approuvée et son spot en ligne.
create or replace function public.video_is_public(p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.spot_videos v join public.spots s on s.id = v.spot_id
    where v.path = p_path and v.status = 'approved' and s.published);
$$;
-- Envoi : dans son propre dossier, avec un spot, sans dépasser 10 fichiers.
create or replace function public.can_upload_video(p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null
    and p_path ~ ('^' || auth.uid()::text || '/[a-z0-9-]{1,60}\.(mp4|mov)$')
    and exists (select 1 from public.spots s where s.owner_id = auth.uid())
    and (select count(*) from storage.objects o where o.bucket_id = 'videos' and o.name like auth.uid()::text || '/%') < 10;
$$;
revoke all on function public.video_is_public(text) from public;
revoke all on function public.can_upload_video(text) from public, anon;
grant execute on function public.video_is_public(text) to anon, authenticated;
grant execute on function public.can_upload_video(text) to authenticated;

drop policy if exists "videos : voir les approuvées et les siennes" on storage.objects;
create policy "videos : voir les approuvées et les siennes" on storage.objects for select to anon, authenticated
  using (bucket_id = 'videos' and (public.video_is_public(name) or split_part(name, '/', 1) = (select auth.uid())::text));
drop policy if exists "videos : envoyer dans son dossier" on storage.objects;
create policy "videos : envoyer dans son dossier" on storage.objects for insert to authenticated
  with check (bucket_id = 'videos' and public.can_upload_video(name));
drop policy if exists "videos : retirer les siennes" on storage.objects;
create policy "videos : retirer les siennes" on storage.objects for delete to authenticated
  using (bucket_id = 'videos' and split_part(name, '/', 1) = (select auth.uid())::text);

/* ---------- Fonctions du vendeur ---------- */
create or replace function public.vendor_add_video(p_path text, p_caption text, p_duration integer)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  mine text;
  new_id uuid;
begin
  if uid is null then raise exception 'Connexion requise'; end if;
  select s.id into mine from public.spots s where s.owner_id = uid;
  if mine is null then raise exception 'Aucun spot'; end if;
  if coalesce(p_path, '') !~ ('^' || uid::text || '/[a-z0-9-]{1,60}\.(mp4|mov)$')
    or not exists (select 1 from storage.objects o where o.bucket_id = 'videos' and o.name = p_path) then
    raise exception 'VIDEO_INVALIDE file';
  end if;
  if p_duration is null or p_duration not between 1 and 31 then raise exception 'VIDEO_INVALIDE duration'; end if;
  if char_length(btrim(coalesce(p_caption, ''))) > 100 then raise exception 'VIDEO_INVALIDE caption'; end if;
  if (select count(*) from public.spot_videos v where v.spot_id = mine and v.status <> 'refused') >= 6 then raise exception 'Trop de vidéos'; end if;
  insert into public.spot_videos (spot_id, owner_id, path, caption, duration, position)
  values (mine, uid, p_path, btrim(coalesce(p_caption, '')), p_duration,
    (select coalesce(max(v.position), -1) + 1 from public.spot_videos v where v.spot_id = mine))
  returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.vendor_videos()
returns table (id uuid, path text, caption text, duration integer, status text, refusal text, created_at timestamptz, reviewed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select v.id, v.path, v.caption, v.duration, v.status, v.refusal, v.created_at, v.reviewed_at
  from public.spot_videos v where v.owner_id = auth.uid()
  order by v.position, v.created_at;
$$;

create or replace function public.vendor_order_videos(p_ids uuid[])
returns void language sql security definer set search_path = '' as $$
  update public.spot_videos v set position = o.rank - 1
  from unnest(p_ids) with ordinality as o(id, rank)
  where v.id = o.id and v.owner_id = auth.uid();
$$;

-- Retire la fiche de la vidéo ; l'application efface ensuite le fichier.
create or replace function public.vendor_delete_video(p_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  gone text;
begin
  delete from public.spot_videos v where v.id = p_id and v.owner_id = auth.uid() returning v.path into gone;
  if gone is null then raise exception 'Vidéo introuvable'; end if;
  return gone;
end;
$$;

/* ---------- Lecture publique ---------- */
create or replace function public.spot_media(p_spot text)
returns table (id uuid, path text, caption text, duration integer)
language sql stable security definer set search_path = '' as $$
  select v.id, v.path, v.caption, v.duration
  from public.spot_videos v join public.spots s on s.id = v.spot_id and s.published
  where v.spot_id = p_spot and v.status = 'approved'
  order by v.position, v.created_at
  limit 6;
$$;

revoke all on function public.spot_media(text) from public;
grant execute on function public.spot_media(text) to anon, authenticated;
revoke all on function public.vendor_add_video(text, text, integer) from public, anon;
revoke all on function public.vendor_videos() from public, anon;
revoke all on function public.vendor_order_videos(uuid[]) from public, anon;
revoke all on function public.vendor_delete_video(uuid) from public, anon;
grant execute on function public.vendor_add_video(text, text, integer) to authenticated;
grant execute on function public.vendor_videos() to authenticated;
grant execute on function public.vendor_order_videos(uuid[]) to authenticated;
grant execute on function public.vendor_delete_video(uuid) to authenticated;
