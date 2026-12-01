-- PorcHub · étape 2 : spots, favoris, avis, blocages et signalements.
-- À exécuter après le script des comptes. Peut être relancé sans risque.

/* ---------- Spots ---------- */
create table if not exists public.spots (
  id text primary key check (id ~ '^[a-z0-9-]{1,60}$'),
  name text not null,
  type text not null check (type in ('four', 'maquis', 'braise', 'rue', 'boucher')),
  commune text not null,
  address text not null,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  -- Note de départ (spots d'essai). Pour un vrai spot : 0 et 0, seuls les avis comptent.
  base_rating numeric(2, 1) not null default 0 check (base_rating between 0 and 5),
  base_reviews integer not null default 0 check (base_reviews >= 0),
  price_min integer not null check (price_min >= 0),
  price_max integer not null check (price_max >= price_min),
  dishes jsonb not null default '[]',
  menu jsonb,
  -- 7 jours, dimanche d'abord ; null = fermé ; « close » > 24 = après minuit.
  hours jsonb not null check (jsonb_typeof(hours) = 'array' and jsonb_array_length(hours) = 7),
  delivery boolean not null default false,
  takeaway boolean not null default false,
  equipments text[] not null default '{}',
  top_rated boolean not null default false,
  phone text,
  published boolean not null default false,
  is_test boolean not null default false
);
alter table public.spots enable row level security;
-- Aucun accès direct : l'application passe par list_spots().
revoke all on table public.spots from anon, authenticated;

/* ---------- Avis ---------- */
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  spot_id text not null references public.spots (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  taste smallint not null default 0 check (taste between 0 and 5),
  portion smallint not null default 0 check (portion between 0 and 5),
  welcome smallint not null default 0 check (welcome between 0 and 5),
  price smallint not null default 0 check (price between 0 and 5),
  body text not null default '' check (char_length(body) <= 500),
  commune text not null default '' check (char_length(commune) <= 40),
  -- Modération : passer à « hidden » dans Table Editor. L'auteur ne peut pas le changer.
  status text not null default 'published' check (status in ('published', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (spot_id, user_id)
);
alter table public.reviews enable row level security;
revoke all on table public.reviews from anon, authenticated;
grant select, delete on table public.reviews to authenticated;
grant insert (spot_id, stars, taste, portion, welcome, price, body, commune) on table public.reviews to authenticated;
grant update (stars, taste, portion, welcome, price, body, commune) on table public.reviews to authenticated;

drop policy if exists "avis : lire les siens" on public.reviews;
create policy "avis : lire les siens" on public.reviews for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "avis : publier en son nom" on public.reviews;
create policy "avis : publier en son nom" on public.reviews for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "avis : modifier les siens" on public.reviews;
create policy "avis : modifier les siens" on public.reviews for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
-- Un avis masqué ne peut pas être effacé puis republié pour contourner la modération.
drop policy if exists "avis : supprimer les siens" on public.reviews;
create policy "avis : supprimer les siens" on public.reviews for delete to authenticated
  using ((select auth.uid()) = user_id and status = 'published');

create or replace function public.touch_review()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.touch_review() from public, anon, authenticated;
drop trigger if exists touch_review on public.reviews;
create trigger touch_review before update of stars, taste, portion, welcome, price, body on public.reviews
  for each row execute function public.touch_review();

/* ---------- Blocages ---------- */
create table if not exists public.blocks (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 30),
  created_at timestamptz not null default now(),
  primary key (user_id, blocked_id),
  check (user_id <> blocked_id)
);
alter table public.blocks enable row level security;
revoke all on table public.blocks from anon, authenticated;
grant select, delete on table public.blocks to authenticated;
grant insert (blocked_id, name) on table public.blocks to authenticated;
drop policy if exists "blocages : les siens" on public.blocks;
create policy "blocages : les siens" on public.blocks for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

/* ---------- Lecture publique ---------- */
create or replace function public.list_spots()
returns table (
  id text, name text, type text, commune text, address text, latitude double precision, longitude double precision,
  rating numeric, reviews bigint, price_min integer, price_max integer, dishes jsonb, menu jsonb, hours jsonb,
  delivery boolean, takeaway boolean, equipments text[], top_rated boolean, phone text, is_test boolean
)
language sql stable security definer set search_path = '' as $$
  select s.id, s.name, s.type, s.commune, s.address, s.latitude, s.longitude,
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

-- Avis des AUTRES personnes : ni numéro ni donnée privée, sans les auteurs bloqués.
create or replace function public.spot_reviews(p_spot text)
returns table (id uuid, author_id uuid, author text, commune text, stars smallint, body text, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select v.id, v.user_id, coalesce(nullif(p.display_name, ''), 'Utilisateur'), v.commune, v.stars, v.body, v.updated_at
  from public.reviews v
  join public.spots s on s.id = v.spot_id and s.published
  left join public.profiles p on p.id = v.user_id
  where v.spot_id = p_spot
    and v.status = 'published'
    and v.user_id is distinct from auth.uid()
    and not exists (select 1 from public.blocks b where b.user_id = auth.uid() and b.blocked_id = v.user_id)
  order by v.updated_at desc
  limit 100;
$$;

revoke all on function public.list_spots() from public;
revoke all on function public.spot_reviews(text) from public;
grant execute on function public.list_spots() to anon, authenticated;
grant execute on function public.spot_reviews(text) to anon, authenticated;

/* ---------- Signalements ---------- */
create table if not exists public.reports (
  id bigint generated always as identity primary key,
  reporter_id uuid default auth.uid() references auth.users (id) on delete set null,
  spot_id text not null references public.spots (id) on delete cascade,
  review_id uuid references public.reviews (id) on delete set null,
  -- Copie du texte signalé, pour pouvoir juger même si l'avis est modifié ensuite.
  review_text text,
  reason text not null check (reason in (
    'Spot fermé définitivement', 'Adresse fausse', 'Horaires ou prix faux', 'Contenu inapproprié', 'Autre problème',
    'Propos insultants', 'Faux avis', 'Publicité ou spam', 'Photo choquante')),
  created_at timestamptz not null default now()
);
alter table public.reports enable row level security;
revoke all on table public.reports from anon, authenticated;
-- Écriture seule : personne ne relit les signalements depuis l'application.
grant insert (spot_id, review_id, reason) on table public.reports to anon, authenticated;
drop policy if exists "signalements : envoyer" on public.reports;
create policy "signalements : envoyer" on public.reports for insert to anon, authenticated
  with check (reporter_id is not distinct from (select auth.uid()));

-- Frein aux envois en masse : 20 par heure et par compte, 60 par heure pour l'ensemble des visiteurs.
create or replace function public.guard_report()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  allowed integer := case when new.reporter_id is null then 60 else 20 end;
begin
  if (select count(*) from public.reports r where r.reporter_id is not distinct from new.reporter_id and r.created_at > now() - interval '1 hour')
     >= allowed then
    raise exception 'Trop de signalements';
  end if;
  new.review_text := (select v.body from public.reviews v where v.id = new.review_id);
  return new;
end;
$$;
revoke all on function public.guard_report() from public, anon, authenticated;
drop trigger if exists guard_report on public.reports;
create trigger guard_report before insert on public.reports for each row execute function public.guard_report();

/* ---------- Favoris ---------- */
create table if not exists public.libraries (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  lists jsonb not null check (jsonb_typeof(lists) = 'array' and pg_column_size(lists) <= 20000),
  updated_at timestamptz not null default now()
);
alter table public.libraries enable row level security;
revoke all on table public.libraries from anon, authenticated;
grant select on table public.libraries to authenticated;
grant insert (lists) on table public.libraries to authenticated;
grant update (lists) on table public.libraries to authenticated;
drop policy if exists "favoris : les siens" on public.libraries;
create policy "favoris : les siens" on public.libraries for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
