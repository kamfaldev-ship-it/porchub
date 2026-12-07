-- PorcHub · offres du jour : l'avantage se dit en francs, pas en pourcentage.
--   - réduction : « -1 000 F » (500, 1 000, 2 000…) ;
--   - ou prix barré : « Menu du soir : 5 000 F → 4 000 F » (la réduction se calcule toute seule).
-- Une offre doit annoncer l'un ou l'autre. Peut être relancé sans risque.

alter table public.offers add column if not exists old_price integer check (old_price is null or old_price between 1 and 999999);
alter table public.offers add column if not exists discount integer check (discount is null or discount between 1 and 999999);

drop function if exists public.vendor_offer_publish(text, text, integer, integer);
drop function if exists public.vendor_my_offer();
drop function if exists public.active_offers();

-- p_discount : réduction en francs. OU p_old_price + p_price : ancien et nouveau prix (la réduction en découle).
create or replace function public.vendor_offer_publish(p_title text, p_details text, p_old_price integer, p_price integer, p_discount integer, p_hours integer)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  mine text := public.vendor_spot_id();
  v_title text := btrim(coalesce(p_title, ''));
  v_details text := btrim(coalesce(p_details, ''));
  v_discount integer;
  v_id uuid;
begin
  if char_length(v_title) not between 3 and 60 or char_length(v_details) > 200 or p_hours is null or p_hours not in (3, 6, 12, 24) then
    raise exception 'SPOT_INVALIDE offre';
  end if;
  if p_old_price is not null or p_price is not null then
    -- Prix barré : les deux prix, et le nouveau est plus bas.
    if p_discount is not null or p_old_price is null or p_price is null or p_old_price not between 1 and 999999 or p_price not between 1 and 999999 or p_price >= p_old_price then
      raise exception 'SPOT_INVALIDE offre';
    end if;
    v_discount := p_old_price - p_price;
  else
    if p_discount is null or p_discount not between 50 and 999999 then raise exception 'SPOT_INVALIDE offre'; end if;
    v_discount := p_discount;
  end if;
  if (select count(*) from public.offers o where o.spot_id = mine and o.created_at > now() - interval '24 hours') >= 5 then
    raise exception 'Trop d’offres';
  end if;
  update public.offers set stopped_at = now() where spot_id = mine and stopped_at is null and ends_at > now();
  insert into public.offers (spot_id, owner_id, title, details, price, old_price, discount, ends_at)
  values (mine, auth.uid(), v_title, v_details, p_price, p_old_price, v_discount, now() + make_interval(hours => p_hours))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.vendor_my_offer()
returns table (id uuid, title text, details text, price integer, old_price integer, discount integer, ends_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare mine text := public.vendor_spot_id();
begin
  return query select o.id, o.title, o.details, o.price, o.old_price, coalesce(o.discount, 0), o.ends_at from public.offers o
    where o.spot_id = mine and o.stopped_at is null and o.ends_at > now() order by o.created_at desc limit 1;
end;
$$;

create or replace function public.active_offers()
returns table (spot_id text, title text, details text, price integer, old_price integer, discount integer, ends_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select o.spot_id, o.title, o.details, o.price, o.old_price, coalesce(o.discount, 0), o.ends_at
  from public.offers o join public.spots s on s.id = o.spot_id
  where o.stopped_at is null and o.ends_at > now() and s.published and s.suspended_at is null
  order by o.created_at desc limit 300;
$$;

revoke all on function public.vendor_offer_publish(text, text, integer, integer, integer, integer), public.vendor_my_offer(), public.active_offers() from public, anon, authenticated;
grant execute on function public.vendor_offer_publish(text, text, integer, integer, integer, integer), public.vendor_my_offer() to authenticated;
grant execute on function public.active_offers() to anon, authenticated;

-- 1500 → « 1 500 »
create or replace function public.francs(n integer) returns text language sql immutable set search_path = '' as $$
  select regexp_replace(n::text, '(\d)(?=(\d{3})+$)', '\1 ', 'g') || ' F';
$$;
revoke all on function public.francs(integer) from public, anon, authenticated;

-- La notification dit l'avantage en francs : « Menu du soir : 5 000 F → 4 000 F » ou « Braisé : -1 000 F ».
create or replace function public.push_sur_offre() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_name text; v_test boolean; v_body text;
begin
  select name, is_test into v_name, v_test from public.spots where id = new.spot_id;
  if v_name is null or v_test then return null; end if;
  v_body := new.title || ' : ' || case when new.old_price is not null then public.francs(new.old_price) || ' → ' || public.francs(new.price) else '-' || public.francs(new.discount) end;
  perform public.push_fans(new.spot_id, 'Offre chez ' || v_name, v_body, jsonb_build_object('kind', 'reply', 'id', new.spot_id), new.owner_id);
  return null;
end $$;
