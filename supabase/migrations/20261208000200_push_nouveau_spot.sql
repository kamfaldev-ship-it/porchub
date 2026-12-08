-- PorcHub · notification « nouveau restaurant » : message selon la commune du téléphone.
--  · téléphone réglé sur la commune du spot  → « …ouvert dans ta commune »
--  · téléphone sans commune (rien choisi)   → « …ouvert pas loin de chez toi »
-- Les téléphones réglés sur une autre commune ne reçoivent rien. Une seule notification par personne. Peut être relancé.

drop function if exists public.push_commune(text, text, text, jsonb, uuid);
create or replace function public.push_commune(p_commune text, p_title text, p_body_commune text, p_body_autour text, p_data jsonb, p_exclude uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in
    select t.user_id, bool_or(t.commune = coalesce(p_commune, '') and t.commune <> '') as ici
    from public.push_tokens t
    where t.user_id is distinct from p_exclude and (t.commune = '' or t.commune = coalesce(p_commune, ''))
    group by t.user_id
    limit 2000
  loop
    perform public.push_enqueue(r.user_id, p_title, case when r.ici then p_body_commune else p_body_autour end, p_data);
  end loop;
end $$;
revoke all on function public.push_commune(text, text, text, text, jsonb, uuid) from public, anon, authenticated;

create or replace function public.push_sur_spot() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.owner_id is null then return null; end if;
  if new.published and not old.published then
    perform public.push_enqueue(new.owner_id, 'Ton spot est en ligne', 'Les clients le voient sur la carte.', jsonb_build_object('kind', 'spot', 'id', new.id));
    -- Première mise en ligne seulement (pas une remise en ligne après correction ou suspension).
    if old.published_at is null and not new.is_test then
      perform public.push_commune(new.commune, 'Nouveau : ' || new.name,
        'Ça te dirait d’aller voir le nouveau restaurant qui est ouvert dans ta commune ?',
        'Ça te dirait de découvrir ce nouveau restaurant qui est ouvert pas loin de chez toi ?',
        jsonb_build_object('kind', 'reply', 'id', new.id), new.owner_id);
    end if;
  elsif not new.published and new.refusal <> '' and new.refusal is distinct from old.refusal then
    perform public.push_enqueue(new.owner_id, 'Ton spot est à corriger', new.refusal, jsonb_build_object('kind', 'spot', 'id', new.id));
  end if;
  if new.suspended_at is not null and old.suspended_at is null and not new.is_test then
    perform public.push_fans(new.id, 'Un de tes favoris est indisponible', new.name || ' n’est plus visible pour le moment.', jsonb_build_object('kind', 'reply', 'id', new.id), new.owner_id);
  end if;
  return null;
end $$;
