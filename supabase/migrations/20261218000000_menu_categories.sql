-- PorcHub · menu complet : plats, accompagnements, boissons et desserts (18 décembre 2026).
-- Chaque ligne du menu garde son nom et son prix ; elle peut en plus porter une catégorie (« kind », « plat » par défaut)
-- et une précision courte (« note » : servi avec alloco ou frites, 33 cl…). Les anciennes lignes restent des plats.
-- Seuls les plats alimentent la fiche rapide (« dishes ») ; l'étoile ne peut marquer qu'un plat. Peut être relancé sans risque.

create or replace function public.vendor_save_menu(p_menu jsonb, p_star integer, p_min integer, p_max integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  mine text := public.vendor_spot_id();
  v_item jsonb;
  v_name text;
  v_kind text;
  v_note text;
  v_entry jsonb;
  v_clean jsonb := '[]';
  v_dishes jsonb := '[]';
  v_count integer;
  v_star integer := p_star;
  i integer;
begin
  if p_menu is null or jsonb_typeof(p_menu) <> 'array' then raise exception 'SPOT_INVALIDE menu'; end if;
  v_count := jsonb_array_length(p_menu);
  if v_count > 60 then raise exception 'SPOT_INVALIDE menu'; end if;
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
  if p_min is null or p_max is null or p_min < 100 or p_max < p_min or p_max > 200000 then raise exception 'SPOT_INVALIDE price'; end if;
  if v_count > 0 then
    if p_star is null or p_star < 0 or p_star >= v_count then raise exception 'SPOT_INVALIDE menu'; end if;
    -- L'étoile sur autre chose qu'un plat (ancienne version de l'application) : on prend le premier plat.
    if (v_clean -> p_star) ? 'kind' then
      v_star := null;
      for i in 0 .. v_count - 1 loop
        if not ((v_clean -> i) ? 'kind') then v_star := i; exit; end if;
      end loop;
    end if;
    if v_star is not null then
      v_dishes := jsonb_build_array(jsonb_build_object('name', v_clean -> v_star -> 'name', 'price', v_clean -> v_star -> 'price'));
      for i in 0 .. v_count - 1 loop
        exit when jsonb_array_length(v_dishes) >= 3;
        if i <> v_star and not ((v_clean -> i) ? 'kind') then
          v_dishes := v_dishes || jsonb_build_array(jsonb_build_object('name', v_clean -> i -> 'name', 'price', v_clean -> i -> 'price'));
        end if;
      end loop;
    end if;
  end if;
  update public.spots set menu = case when v_count = 0 then null else v_clean end, dishes = v_dishes, price_min = p_min, price_max = p_max
  where id = mine;
end;
$$;
revoke all on function public.vendor_save_menu(jsonb, integer, integer, integer) from public, anon;
grant execute on function public.vendor_save_menu(jsonb, integer, integer, integer) to authenticated;
