-- PorcHub · le menu dès l'inscription du spot (19 décembre 2026).
-- Le plat principal (dish_name, dish_price) devient obligatoire dans l'application. Le reste du menu (autres plats,
-- accompagnements, boissons, desserts) est facultatif et part avec le spot : submit_spot accepte maintenant « menu »,
-- la liste complète, plat principal en premier. Sans « menu », le menu en place ne change pas (anciennes versions de
-- l'application). Mêmes règles que vendor_save_menu. Peut être relancé sans risque.

/* ---------- Un menu propre, ou une erreur ---------- */
create or replace function public.menu_propre(p_menu jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  v_item jsonb;
  v_name text;
  v_kind text;
  v_note text;
  v_entry jsonb;
  v_clean jsonb := '[]';
begin
  if p_menu is null or jsonb_typeof(p_menu) = 'null' then return null; end if;
  if jsonb_typeof(p_menu) <> 'array' or jsonb_array_length(p_menu) > 60 then raise exception 'SPOT_INVALIDE menu'; end if;
  for v_item in select * from jsonb_array_elements(p_menu) loop
    if jsonb_typeof(v_item) <> 'object' then raise exception 'SPOT_INVALIDE menu'; end if;
    v_name := btrim(coalesce(v_item ->> 'name', ''));
    v_kind := coalesce(v_item ->> 'kind', 'plat');
    v_note := btrim(coalesce(v_item ->> 'note', ''));
    if char_length(v_name) not between 2 and 60 or coalesce(v_item ->> 'price', '') !~ '^[0-9]{1,6}$' then raise exception 'SPOT_INVALIDE menu'; end if;
    if (v_item ->> 'price')::integer not between 100 and 200000 then raise exception 'SPOT_INVALIDE menu'; end if;
    if v_kind not in ('plat', 'accompagnement', 'boisson', 'dessert') or char_length(v_note) > 80 then raise exception 'SPOT_INVALIDE menu'; end if;
    v_entry := jsonb_build_object('name', v_name, 'price', (v_item ->> 'price')::integer);
    if v_kind <> 'plat' then v_entry := v_entry || jsonb_build_object('kind', v_kind); end if;
    if v_note <> '' then v_entry := v_entry || jsonb_build_object('note', v_note); end if;
    v_clean := v_clean || jsonb_build_array(v_entry);
  end loop;
  return case when jsonb_array_length(v_clean) = 0 then null else v_clean end;
end;
$$;
revoke all on function public.menu_propre(jsonb) from public, anon, authenticated;

/* ---------- Le menu du spot actif, pour qu'une correction avant la mise en ligne le garde ---------- */
create or replace function public.my_spot_menu()
returns jsonb language sql stable security definer set search_path = '' as $$
  select s.menu from public.spots s where s.id = public.current_spot_id();
$$;
revoke all on function public.my_spot_menu() from public, anon;
grant execute on function public.my_spot_menu() to authenticated;

/* ---------- Envoi du spot : le menu part avec lui ---------- */
-- submit_spot a déjà été corrigée sur place par plusieurs migrations : on modifie la définition en vigueur,
-- juste avant ses deux « return » (correction d'un spot pas encore en ligne, nouveau spot).
do $$
declare
  v_def text := pg_get_functiondef('public.submit_spot(jsonb)'::regprocedure);
  v_update text := $q$    where id = mine.id;
    return mine.id;$q$;
  v_insert text := $q$  update public.profiles set active_spot = v_id where id = uid;
  return v_id;$q$;
begin
  if position('menu_propre' in v_def) > 0 then return; end if;
  if position(v_update in v_def) = 0 or position(v_insert in v_def) = 0 then
    raise exception 'submit_spot : points d''insertion introuvables';
  end if;
  v_def := replace(v_def, v_update, $q$    where id = mine.id;
    if p ? 'menu' then update public.spots set menu = public.menu_propre(p -> 'menu') where id = mine.id; end if;
    return mine.id;$q$);
  v_def := replace(v_def, v_insert, $q$  if p ? 'menu' then update public.spots set menu = public.menu_propre(p -> 'menu') where id = v_id; end if;
  update public.profiles set active_spot = v_id where id = uid;
  return v_id;$q$);
  execute v_def;
end $$;
revoke all on function public.submit_spot(jsonb) from public, anon;
grant execute on function public.submit_spot(jsonb) to authenticated;
