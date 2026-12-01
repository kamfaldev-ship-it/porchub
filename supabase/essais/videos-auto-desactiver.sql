-- PorcHub · Fin du réglage d'essai : les vidéos attendent de nouveau une vérification.
-- ATTENTION : toutes les vidéos publiées repassent en attente, pour être revues une par une.
-- Peut être relancé sans risque.

drop trigger if exists essai_publier_video on public.spot_videos;
drop function if exists public.essai_publier_video();
update public.spot_videos set status = 'pending' where status = 'approved';
