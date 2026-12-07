-- PorcHub · offres du jour : un vendeur dont le spot est en ligne publie une offre limitée dans le temps
-- (« Braisé -10 % jusqu'à 20 h »). Les clients la voient sur la liste et sur la fiche ; ceux qui ont le spot en favori
-- reçoivent une notification. Peut être relancé sans risque.

create table if not exists public.offers (
  id uuid primary key default gen_random_uuid(),
  spot_id text not null references public.spots (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 60),
  details text not null default '' check (char_length(details) <= 200),
  price integer check (price is null or price between 1 and 999999),
  created_at timestamptz not null default now(),
  ends_at timestamptz not null,
  stopped_at timestamptz
);
create index if not exists offers_par_spot on public.offers (spot_id, created_at desc);
alter table public.offers enable row level security;
revoke all on table public.offers from anon, authenticated;

-- Publier : une seule offre active par spot (la nouvelle remplace l'ancienne), 5 offres par 24 h au plus.
create or replace function public.vendor_offer_publish(p_title text, p_details text, p_price integer, p_hours integer)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  mine text := public.vendor_spot_id();
  v_title text := btrim(coalesce(p_title, ''));
  v_details text := btrim(coalesce(p_details, ''));
  v_id uuid;
begin
  if char_length(v_title) not between 3 and 60 or char_length(v_details) > 200
     or (p_price is not null and p_price not between 1 and 999999) or p_hours is null or p_hours not in (3, 6, 12, 24) then
    raise exception 'SPOT_INVALIDE offre';
  end if;
  if (select count(*) from public.offers o where o.spot_id = mine and o.created_at > now() - interval '24 hours') >= 5 then
    raise exception 'Trop d’offres';
  end if;
  update public.offers set stopped_at = now() where spot_id = mine and stopped_at is null and ends_at > now();
  insert into public.offers (spot_id, owner_id, title, details, price, ends_at)
  values (mine, auth.uid(), v_title, v_details, p_price, now() + make_interval(hours => p_hours))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.vendor_offer_stop()
returns void language plpgsql security definer set search_path = '' as $$
declare mine text := public.vendor_spot_id();
begin
  update public.offers set stopped_at = now() where spot_id = mine and stopped_at is null and ends_at > now();
end;
$$;

-- (Relançable après la migration 000600, qui change ces deux fonctions.)
drop function if exists public.vendor_my_offer();
drop function if exists public.active_offers();

-- L'offre en cours du vendeur (aucune ligne : pas d'offre).
create or replace function public.vendor_my_offer()
returns table (id uuid, title text, details text, price integer, ends_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare mine text := public.vendor_spot_id();
begin
  return query select o.id, o.title, o.details, o.price, o.ends_at from public.offers o
    where o.spot_id = mine and o.stopped_at is null and o.ends_at > now() order by o.created_at desc limit 1;
end;
$$;

-- Lecture publique : les offres en cours des spots en ligne.
create or replace function public.active_offers()
returns table (spot_id text, title text, details text, price integer, ends_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select o.spot_id, o.title, o.details, o.price, o.ends_at
  from public.offers o join public.spots s on s.id = o.spot_id
  where o.stopped_at is null and o.ends_at > now() and s.published and s.suspended_at is null
  order by o.created_at desc limit 300;
$$;

revoke all on function public.vendor_offer_publish(text, text, integer, integer), public.vendor_offer_stop(), public.vendor_my_offer(), public.active_offers() from public, anon, authenticated;
grant execute on function public.vendor_offer_publish(text, text, integer, integer), public.vendor_offer_stop(), public.vendor_my_offer() to authenticated;
grant execute on function public.active_offers() to anon, authenticated;

-- Une nouvelle offre prévient ceux qui ont le spot en favori (réglage « Mes favoris »), hors spots d'essai.
create or replace function public.push_sur_offre() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_name text; v_test boolean;
begin
  select name, is_test into v_name, v_test from public.spots where id = new.spot_id;
  if v_name is null or v_test then return null; end if;
  perform public.push_fans(new.spot_id, 'Offre chez ' || v_name, new.title, jsonb_build_object('kind', 'reply', 'id', new.spot_id), new.owner_id);
  return null;
end $$;
revoke all on function public.push_sur_offre() from public, anon, authenticated;
drop trigger if exists push_offre on public.offers;
create trigger push_offre after insert on public.offers for each row execute function public.push_sur_offre();
