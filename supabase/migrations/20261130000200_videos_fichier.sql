-- PorcHub · étape 5 bis : une vidéo enregistrée reste liée au fichier exact qui a été envoyé.
-- Sans cela, un vendeur pouvait effacer le fichier d'une vidéo approuvée puis envoyer un autre contenu sous le même nom.
-- À exécuter après le script des vidéos. Peut être relancé sans risque.
-- Si le script des vidéos est relancé un jour, relancer celui-ci juste après.

/* 1. Le nom d'une vidéo enregistrée ne peut plus être repris. */
create or replace function public.can_upload_video(p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null
    and p_path ~ ('^' || auth.uid()::text || '/[a-z0-9-]{1,60}\.(mp4|mov)$')
    and exists (select 1 from public.spots s where s.owner_id = auth.uid())
    and not exists (select 1 from public.spot_videos v where v.path = p_path)
    and (select count(*) from storage.objects o where o.bucket_id = 'videos' and o.name like auth.uid()::text || '/%') < 10;
$$;

/* 2. L'empreinte du fichier est gardée à l'enregistrement ; un fichier différent n'est jamais montré. */
alter table public.spot_videos add column if not exists file_id uuid;
alter table public.spot_videos add column if not exists file_mark text;

create or replace function public.video_file_mark(p_version text, p_metadata jsonb)
returns text language sql immutable set search_path = '' as $$
  select concat_ws('|', p_version, p_metadata ->> 'eTag');
$$;
revoke all on function public.video_file_mark(text, jsonb) from public, anon, authenticated;

create or replace function public.keep_video_file()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select o.id, public.video_file_mark(o.version, o.metadata) into new.file_id, new.file_mark
  from storage.objects o where o.bucket_id = 'videos' and o.name = new.path;
  return new;
end;
$$;
revoke all on function public.keep_video_file() from public, anon, authenticated;
drop trigger if exists keep_video_file on public.spot_videos;
create trigger keep_video_file before insert on public.spot_videos for each row execute function public.keep_video_file();

-- Vidéos déjà enregistrées avant ce script : on retient leur fichier actuel (à vérifier avant de les approuver).
update public.spot_videos v set file_id = o.id, file_mark = public.video_file_mark(o.version, o.metadata)
from storage.objects o
where v.file_id is null and o.bucket_id = 'videos' and o.name = v.path;

create or replace function public.video_is_public(p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.spot_videos v
    join public.spots s on s.id = v.spot_id
    join storage.objects o on o.bucket_id = 'videos' and o.name = v.path
      and o.id = v.file_id and public.video_file_mark(o.version, o.metadata) = v.file_mark
    where v.path = p_path and v.status = 'approved' and s.published);
$$;

create or replace function public.spot_media(p_spot text)
returns table (id uuid, path text, caption text, duration integer)
language sql stable security definer set search_path = '' as $$
  select v.id, v.path, v.caption, v.duration
  from public.spot_videos v
  join public.spots s on s.id = v.spot_id and s.published
  where v.spot_id = p_spot and v.status = 'approved' and public.video_is_public(v.path)
  order by v.position, v.created_at
  limit 6;
$$;
