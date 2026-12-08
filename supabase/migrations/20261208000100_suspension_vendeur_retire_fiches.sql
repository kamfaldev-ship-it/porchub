-- PorcHub · suspendre un vendeur retire aussi ses fiches de la carte.
-- Avant : « Suspendre le compte » ne touchait que le profil ; ses fiches restaient publiées (affichées « fermé »).
-- Maintenant : ses fiches passent en « suspendu » (published = false), comme avec « Suspendre le restaurant ».
-- Réactiver le compte ne republie rien : l'équipe revalide chaque fiche (admin_validate_spot).

create or replace function public.admin_suspend_user(p_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  why text := btrim(coalesce(p_reason, ''));
begin
  perform public.admin_check('admin');
  perform public.admin_target(p_id);
  if char_length(why) not between 2 and 300 then raise exception 'MOTIF'; end if;
  update public.profiles set suspended_at = now(), suspension = why where id = p_id;
  update public.spots set published = false, suspended_at = coalesce(suspended_at, now()),
    refusal = 'Compte suspendu par l’équipe PorcHub : ' || why
  where owner_id = p_id and suspended_at is null;
  perform public.admin_note('Compte suspendu', 'user', p_id::text, why);
end;
$$;

-- Rattrapage : les fiches des vendeurs déjà suspendus.
update public.spots s set published = false, suspended_at = now(),
  refusal = 'Compte suspendu par l’équipe PorcHub'
from public.profiles p
where s.owner_id = p.id and p.suspended_at is not null and s.suspended_at is null;
