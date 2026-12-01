-- PorcHub · étape 3 : inscription des vendeurs et de leur spot.
-- À exécuter après les scripts de l'étape 2. Peut être relancé sans risque.
--
-- Modération (Table Editor, table « spots ») :
--   accepter : passer « published » à true
--   refuser  : laisser « published » à false et écrire la raison dans « refusal »

alter table public.spots add column if not exists owner_id uuid references auth.users (id) on delete cascade;
alter table public.spots add column if not exists landmark text not null default '' check (char_length(landmark) <= 120);
alter table public.spots add column if not exists dine_in boolean not null default true;
alter table public.spots add column if not exists refusal text not null default '' check (char_length(refusal) <= 300);
alter table public.spots add column if not exists submitted_at timestamptz;
-- Première version : un seul spot par compte.
create unique index if not exists spots_un_par_compte on public.spots (owner_id) where owner_id is not null;

-- Seule porte d'entrée : tout est revérifié ici, quoi que l'application envoie.
create or replace function public.submit_spot(p jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  mine public.spots%rowtype;
  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_type text := coalesce(p ->> 'type', '');
  v_commune text := coalesce(p ->> 'commune', '');
  v_address text := btrim(coalesce(p ->> 'address', ''));
  v_landmark text := btrim(coalesce(p ->> 'landmark', ''));
  v_phone text := coalesce(p ->> 'phone', '');
  v_dish text := btrim(coalesce(p ->> 'dish_name', ''));
  v_hours jsonb := p -> 'hours';
  v_day jsonb;
  v_open numeric;
  v_close numeric;
  v_open_days integer := 0;
  v_dine_in boolean := coalesce(p -> 'dine_in' = 'true'::jsonb, false);
  v_takeaway boolean := coalesce(p -> 'takeaway' = 'true'::jsonb, false);
  v_delivery boolean := coalesce(p -> 'delivery' = 'true'::jsonb, false);
  v_min integer;
  v_max integer;
  v_dish_price integer;
  v_lat double precision;
  v_lon double precision;
  v_dishes jsonb := '[]';
  v_id text;
begin
  if uid is null then raise exception 'Connexion requise'; end if;
  if char_length(v_name) not between 2 and 60 then raise exception 'SPOT_INVALIDE name'; end if;
  if v_type not in ('maquis', 'four', 'rue', 'boucher') then raise exception 'SPOT_INVALIDE type'; end if;
  if v_commune not in ('Cocody', 'Yopougon', 'Marcory', 'Plateau', 'Treichville', 'Abobo', 'Koumassi', 'Port-Bouët', 'Attécoubé', 'Adjamé') then
    raise exception 'SPOT_INVALIDE commune';
  end if;
  if char_length(v_address) not between 3 and 120 then raise exception 'SPOT_INVALIDE address'; end if;
  if char_length(v_landmark) > 120 then raise exception 'SPOT_INVALIDE landmark'; end if;
  if v_phone <> '' and v_phone !~ '^\+2250[0-9]{9}$' then raise exception 'SPOT_INVALIDE phone'; end if;

  if v_hours is null or jsonb_typeof(v_hours) <> 'array' then raise exception 'SPOT_INVALIDE hours'; end if;
  if jsonb_array_length(v_hours) <> 7 then raise exception 'SPOT_INVALIDE hours'; end if;
  for v_day in select * from jsonb_array_elements(v_hours) loop
    continue when jsonb_typeof(v_day) = 'null';
    if jsonb_typeof(v_day) <> 'object' or jsonb_typeof(v_day -> 'open') is distinct from 'number' or jsonb_typeof(v_day -> 'close') is distinct from 'number' then
      raise exception 'SPOT_INVALIDE hours';
    end if;
    v_open := (v_day ->> 'open')::numeric;
    v_close := (v_day ->> 'close')::numeric;
    if v_open <> trunc(v_open) or v_close <> trunc(v_close) or v_open not between 0 and 23 or v_close <= v_open or v_close > v_open + 24 then
      raise exception 'SPOT_INVALIDE hours';
    end if;
    v_open_days := v_open_days + 1;
  end loop;
  if v_open_days = 0 then raise exception 'SPOT_INVALIDE hours'; end if;

  if not (v_dine_in or v_takeaway or v_delivery) then raise exception 'SPOT_INVALIDE service'; end if;

  if coalesce(p ->> 'price_min', '') !~ '^[0-9]{1,6}$' or coalesce(p ->> 'price_max', '') !~ '^[0-9]{1,6}$' then raise exception 'SPOT_INVALIDE price'; end if;
  v_min := (p ->> 'price_min')::integer;
  v_max := (p ->> 'price_max')::integer;
  if v_min < 100 or v_max < v_min or v_max > 200000 then raise exception 'SPOT_INVALIDE price'; end if;

  if v_dish <> '' then
    if char_length(v_dish) > 40 or coalesce(p ->> 'dish_price', '') !~ '^[0-9]{1,6}$' then raise exception 'SPOT_INVALIDE dish'; end if;
    v_dish_price := (p ->> 'dish_price')::integer;
    if v_dish_price < 100 or v_dish_price > 200000 then raise exception 'SPOT_INVALIDE dish'; end if;
    v_dishes := jsonb_build_array(jsonb_build_object('name', v_dish, 'price', v_dish_price));
  end if;

  if jsonb_typeof(p -> 'latitude') is distinct from 'number' or jsonb_typeof(p -> 'longitude') is distinct from 'number' then
    raise exception 'SPOT_INVALIDE position';
  end if;
  v_lat := (p ->> 'latitude')::double precision;
  v_lon := (p ->> 'longitude')::double precision;
  -- Le grand Abidjan.
  if v_lat not between 5.15 and 5.55 or v_lon not between -4.25 and -3.75 then raise exception 'SPOT_INVALIDE position'; end if;

  select * into mine from public.spots s where s.owner_id = uid;
  if found then
    -- Un spot en ligne a été vérifié : il ne change pas sans nouvelle vérification (à venir).
    if mine.published then raise exception 'Spot déjà en ligne'; end if;
    update public.spots set
      name = v_name, type = v_type, commune = v_commune, address = v_address, landmark = v_landmark,
      phone = nullif(v_phone, ''), hours = v_hours, dine_in = v_dine_in, takeaway = v_takeaway, delivery = v_delivery,
      price_min = v_min, price_max = v_max, dishes = v_dishes, latitude = v_lat, longitude = v_lon,
      refusal = '', submitted_at = now()
    where id = mine.id;
    return mine.id;
  end if;

  v_id := 'v-' || replace(gen_random_uuid()::text, '-', '');
  insert into public.spots (id, owner_id, name, type, commune, address, landmark, phone, hours, dine_in, takeaway, delivery,
    price_min, price_max, dishes, latitude, longitude, submitted_at, published, is_test)
  values (v_id, uid, v_name, v_type, v_commune, v_address, v_landmark, nullif(v_phone, ''), v_hours, v_dine_in, v_takeaway, v_delivery,
    v_min, v_max, v_dishes, v_lat, v_lon, now(), false, false);
  return v_id;
end;
$$;

create or replace function public.my_spot()
returns table (
  id text, name text, type text, commune text, address text, landmark text, phone text, hours jsonb,
  dine_in boolean, takeaway boolean, delivery boolean, price_min integer, price_max integer, dishes jsonb,
  latitude double precision, longitude double precision, published boolean, refusal text
)
language sql stable security definer set search_path = '' as $$
  select s.id, s.name, s.type, s.commune, s.address, s.landmark, s.phone, s.hours, s.dine_in, s.takeaway, s.delivery,
    s.price_min, s.price_max, s.dishes, s.latitude, s.longitude, s.published, s.refusal
  from public.spots s
  where s.owner_id = auth.uid();
$$;

revoke all on function public.submit_spot(jsonb) from public, anon;
revoke all on function public.my_spot() from public, anon;
grant execute on function public.submit_spot(jsonb) to authenticated;
grant execute on function public.my_spot() to authenticated;

-- Le repère s'affiche avec l'adresse (même forme de résultat qu'à l'étape 2).
create or replace function public.list_spots()
returns table (
  id text, name text, type text, commune text, address text, latitude double precision, longitude double precision,
  rating numeric, reviews bigint, price_min integer, price_max integer, dishes jsonb, menu jsonb, hours jsonb,
  delivery boolean, takeaway boolean, equipments text[], top_rated boolean, phone text, is_test boolean
)
language sql stable security definer set search_path = '' as $$
  select s.id, s.name, s.type, s.commune,
    case when s.landmark <> '' then s.address || ' · ' || s.landmark else s.address end,
    s.latitude, s.longitude,
    coalesce(round((s.base_rating * s.base_reviews + coalesce(r.total, 0)) / nullif(s.base_reviews + coalesce(r.n, 0), 0), 1), 0),
    s.base_reviews + coalesce(r.n, 0),
    s.price_min, s.price_max, s.dishes, s.menu, s.hours, s.delivery, s.takeaway, s.equipments, s.top_rated, s.phone, s.is_test
  from public.spots s
  left join (
    select v.spot_id, count(*) as n, sum(v.stars) as total from public.reviews v where v.status = 'published' group by v.spot_id
  ) r on r.spot_id = s.id
  where s.published
  order by s.id;
$$;

-- Un vendeur ne note pas son propre spot.
create or replace function public.guard_own_review()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.spots s where s.id = new.spot_id and s.owner_id = new.user_id) then
    raise exception 'Pas d’avis sur son propre spot';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_own_review() from public, anon, authenticated;
drop trigger if exists guard_own_review on public.reviews;
create trigger guard_own_review before insert or update on public.reviews for each row execute function public.guard_own_review();
