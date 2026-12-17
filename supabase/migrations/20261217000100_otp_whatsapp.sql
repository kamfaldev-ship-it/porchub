-- PorcHub · numéro prouvé par un code WhatsApp (VerifyWay), à l'inscription et au changement de téléphone.
-- Décision du 17 décembre 2026 : les clients et les vendeurs reçoivent un code à 6 chiffres sur WhatsApp pour créer
-- leur compte ou récupérer le leur sur un nouveau téléphone. Le code est créé et vérifié par la fonction « compte » ;
-- VerifyWay ne fait que le livrer. Tout passe par cette fonction (rôle service) : la table n'est lisible par personne d'autre.
--
-- Mise en route, une fois la fonction « compte » redéployée avec le secret VERIFYWAY_API_KEY :
--   update public.server_flags set enabled = true where key = 'otp_inscription';
-- Tant que c'est « false », rien ne change : les comptes se créent sans code, comme avant. Relançable sans risque.

-- Un seul code actif par numéro : empreinte (jamais le code), expiration 10 min, essais, et compteurs d'envoi.
create table if not exists public.codes_otp (
  phone text primary key,
  empreinte text not null,
  expire timestamptz not null,
  essais integer not null default 0,
  envoye timestamptz not null default now(),
  envois integer not null default 1,
  fenetre timestamptz not null default now()
);

alter table public.codes_otp enable row level security;
revoke all on table public.codes_otp from anon, authenticated;
grant select, insert, update, delete on public.codes_otp to service_role;

-- Interrupteur (éteint par défaut), lu par la fonction « compte ».
insert into public.server_flags (key, enabled) values ('otp_inscription', false) on conflict (key) do nothing;
grant select on public.server_flags to service_role;
