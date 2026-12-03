-- PorcHub · catégories premium (2026-12-03).
-- Les 5 catégories : Restaurant (four), Rôtisserie & grill (grill, ancien « porc braisé »),
-- Lounge & bar-grill (lounge), Boucherie-charcuterie (boucher), Traiteur & événements (traiteur).
-- « Maquis » et « Vendeur de rue » disparaissent.
-- À coller dans Supabase > SQL Editor, puis « Run ». Peut être relancé sans risque.

-- Si l'un de VOS spots (pas un spot d'essai) est encore « maquis » ou « vendeur de rue », le script s'arrête et le nomme.
-- Écrivez alors sa nouvelle catégorie entre les apostrophes ci-dessous (four, grill, lounge, boucher ou traiteur), puis relancez.
select set_config('porchub.nouvelle_categorie', '', false);

do $$
declare
  v_new text := coalesce(current_setting('porchub.nouvelle_categorie', true), '');
  v_list text;
begin
  select string_agg(format('« %s » (%s)', name, type), ', ') into v_list
  from public.spots where type in ('maquis', 'rue') and not is_test;
  if v_list is not null and v_new not in ('four', 'grill', 'lounge', 'boucher', 'traiteur') then
    raise exception 'Choisissez la nouvelle catégorie de : %. Écrivez-la en haut du script (four, grill, lounge, boucher ou traiteur), puis relancez.', v_list;
  end if;

  alter table public.spots drop constraint if exists spots_type_check;
  update public.spots set type = 'grill' where type = 'braise';
  update public.spots set type = v_new where type in ('maquis', 'rue') and not is_test;

  -- Spots d'essai (is_test) : mêmes noms et catégories que l'application.
  update public.spots set name = 'Le Lounge d’Angré', type = 'lounge' where id = 'maquis-angre' and is_test;
  update public.spots set type = 'grill' where id = 'grille-dor' and is_test;
  update public.spots set name = 'Maison Adjoua Traiteur', type = 'traiteur' where id = 'maman-adjoua' and is_test;
  update public.spots set name = 'Nanan Lounge', type = 'lounge' where id = 'chez-nanan' and is_test;
  update public.spots set type = 'traiteur' where id = 'coin-du-porc' and is_test;

  alter table public.spots add constraint spots_type_check check (type in ('four', 'grill', 'lounge', 'boucher', 'traiteur'));
end $$;

-- Inscription d'un spot : le serveur accepte les 5 catégories, et seulement elles.
do $$
declare
  v_def text := pg_get_functiondef('public.submit_spot(jsonb)'::regprocedure);
  v_old text := $q$v_type not in ('maquis', 'four', 'rue', 'boucher')$q$;
begin
  if position(v_old in v_def) > 0 then
    execute replace(v_def, v_old, $q$v_type not in ('four', 'grill', 'lounge', 'boucher', 'traiteur')$q$);
  elsif position($q$'grill', 'lounge', 'boucher', 'traiteur'$q$ in v_def) = 0 then
    raise exception 'submit_spot : contrôle des catégories introuvable';
  end if;
end $$;
