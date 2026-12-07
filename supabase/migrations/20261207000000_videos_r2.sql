-- PorcHub · les vidéos passent de Supabase Storage à Cloudflare R2 (Worker « porchub-videos »).
-- Interrupteur : server_flags.videos_r2. Éteint (par défaut), tout reste comme avant. Allumé, les nouvelles vidéos
-- sont dans R2 : la base ne regarde plus storage.objects pour elles (le Worker a déjà vérifié le fichier à l'envoi).
-- Les vidéos déjà enregistrées gardent leur comportement tant que `r2` est faux ; passer `r2` à vrai une fois le fichier copié.

insert into public.server_flags (key, enabled) values ('videos_r2', false) on conflict (key) do nothing;

alter table public.spot_videos add column if not exists r2 boolean not null default false;
alter table public.spot_videos add column if not exists size bigint check (size is null or size between 1 and 20971520);

-- Niveau de la personne connectée dans l'équipe (0 : aucun, 1 lecteur, 2 modérateur, 3 admin). Pour le Worker.
create or replace function public.video_equipe()
returns integer language sql stable security definer set search_path = '' as $$
  select public.admin_level(public.admin_role());
$$;
revoke all on function public.video_equipe() from public, anon;
grant execute on function public.video_equipe() to authenticated;

-- Un fichier est lisible par tous seulement quand sa vidéo est approuvée et son spot en ligne.
create or replace function public.video_is_public(p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.spot_videos v
    join public.spots s on s.id = v.spot_id
    where v.path = p_path and v.status = 'approved' and s.published
      and (v.r2 or exists (
        select 1 from storage.objects o
        where o.bucket_id = 'videos' and o.name = v.path and o.id = v.file_id
          and public.video_file_mark(o.version, o.metadata) = v.file_mark)));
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

-- p_size : poids envoyé (information pour l'équipe seulement).
drop function if exists public.vendor_add_video(text, text, integer);
create or replace function public.vendor_add_video(p_path text, p_caption text, p_duration integer, p_size bigint default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  mine text;
  new_id uuid;
  in_r2 boolean := coalesce((select f.enabled from public.server_flags f where f.key = 'videos_r2'), false);
begin
  if uid is null then raise exception 'Connexion requise'; end if;
  select s.id into mine from public.spots s where s.owner_id = uid;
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

create or replace function public.admin_videos()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_check('reader');
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', v.id, 'spot_id', s.id, 'spot_name', s.name, 'commune', s.commune, 'spot_status', public.spot_status(s),
      'path', v.path, 'caption', v.caption, 'duration', v.duration, 'created_at', v.created_at,
      'rank', (select count(*) from public.spot_videos w where w.spot_id = v.spot_id and w.created_at <= v.created_at),
      'size', coalesce(v.size, (select (o.metadata ->> 'size')::bigint from storage.objects o where o.bucket_id = 'videos' and o.name = v.path))
    ) order by v.created_at)
    from public.spot_videos v join public.spots s on s.id = v.spot_id
    where v.status = 'pending'), '[]');
end;
$$;
