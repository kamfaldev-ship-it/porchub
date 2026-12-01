-- PorcHub · RÉGLAGE D'ESSAI : les vidéos sont publiées sans vérification.
-- À RETIRER AVANT TOUTE PUBLICATION de l'application (script videos-auto-desactiver.sql).
-- Les clients ne voient toujours que les vidéos des spots en ligne, et seulement le fichier enregistré.
-- Peut être relancé sans risque.

create or replace function public.essai_publier_video()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.status := 'approved';
  new.reviewed_at := now();
  return new;
end;
$$;
revoke all on function public.essai_publier_video() from public, anon, authenticated;
drop trigger if exists essai_publier_video on public.spot_videos;
create trigger essai_publier_video before insert on public.spot_videos for each row execute function public.essai_publier_video();

-- Les vidéos déjà en attente sont publiées aussi (pas les refusées).
update public.spot_videos set status = 'approved' where status = 'pending';
