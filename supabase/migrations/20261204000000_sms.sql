-- Codes de vérification par SMS (Orange) : au plus 3 SMS par numéro et par 24 h.
-- C'est la règle d'Orange (conditions de l'API SMS Côte d'Ivoire, art. 4.9), et ça limite la facture en cas d'abus.
-- Seule la fonction `send-sms` (clé de service) s'en sert ; personne d'autre ne lit ni n'écrit ces lignes.
-- Relançable sans erreur.

create table if not exists public.sms_envois (
  id bigint generated always as identity primary key,
  phone text not null,
  sent_at timestamptz not null default now()
);
create index if not exists sms_envois_phone_sent_at on public.sms_envois (phone, sent_at);
alter table public.sms_envois enable row level security;
revoke all on public.sms_envois from public, anon, authenticated;

/** Réserve un envoi pour ce numéro s'il en reste ; `false` si le quota du jour est atteint. */
create or replace function public.sms_autorise(p_phone text, p_max int default 3)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  n int;
begin
  -- Deux demandes simultanées pour le même numéro ne peuvent pas dépasser le quota.
  perform pg_advisory_xact_lock(hashtext('sms:' || p_phone));
  delete from public.sms_envois where sent_at < now() - interval '2 days';
  select count(*) into n from public.sms_envois where phone = p_phone and sent_at > now() - interval '24 hours';
  if n >= p_max then
    return false;
  end if;
  insert into public.sms_envois (phone) values (p_phone);
  return true;
end;
$$;

revoke all on function public.sms_autorise(text, int) from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.sms_autorise(text, int) to service_role;
  end if;
end;
$$;
