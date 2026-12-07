-- PorcHub · connexion par numéro, sans code envoyé (décision du 5 décembre 2026).
-- Clients : prénom + numéro saisi deux fois. Le compte est tenu par un secret gardé sur le téléphone
--           (jamais vu par la personne) : elle reste connectée et n'a rien à retenir.
-- Vendeurs et équipe : numéro + code à 4 chiffres, vérifié par la fonction « compte » avec blocage après
--           5 erreurs (15 minutes), puis 10 erreurs (déblocage par l'équipe).
-- Changement de téléphone ou code oublié : l'équipe donne un code de récupération à 6 chiffres (24 h).
-- Tout passe par la fonction « compte » (rôle service) : ces tables ne sont lisibles par personne d'autre.
-- Peut être relancé sans risque.

-- Code à 4 chiffres des comptes vendeurs : empreinte PBKDF2 (sel propre à chaque compte + poivre de la fonction).
create table if not exists public.codes_pin (
  user_id uuid primary key references auth.users (id) on delete cascade,
  empreinte text not null,
  sel text not null,
  modifie timestamptz not null default now()
);

-- Erreurs de code par numéro.
create table if not exists public.connexion_essais (
  phone text primary key,
  echecs integer not null default 0,
  bloque_jusqua timestamptz
);

-- Code de récupération donné par l'équipe (un seul actif par numéro).
create table if not exists public.codes_recuperation (
  phone text primary key,
  empreinte text not null,
  expire timestamptz not null,
  essais integer not null default 0,
  cree_par uuid references auth.users (id) on delete set null,
  cree timestamptz not null default now()
);

alter table public.codes_pin enable row level security;
alter table public.connexion_essais enable row level security;
alter table public.codes_recuperation enable row level security;
revoke all on table public.codes_pin, public.connexion_essais, public.codes_recuperation from anon, authenticated;

-- Compte d'un numéro (format Supabase : 225XXXXXXXXXX, sans « + »). Réservé à la fonction « compte ».
create or replace function public.compte_par_numero(p_phone text)
returns uuid language sql stable security definer set search_path = '' as $$
  select u.id from auth.users u where u.phone = p_phone limit 1;
$$;
revoke all on function public.compte_par_numero(text) from public, anon, authenticated;

-- L'app demande si le compte connecté a déjà un code vendeur (sinon, elle propose d'en créer un).
create or replace function public.a_un_code()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.codes_pin c where c.user_id = auth.uid());
$$;
revoke all on function public.a_un_code() from public, anon;
grant execute on function public.a_un_code() to authenticated;
