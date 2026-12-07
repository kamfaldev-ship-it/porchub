-- Numéro des vendeurs prouvé par un code WhatsApp, avant l'envoi de leur spot. Relançable sans erreur.
--
-- Connexion sans mot de passe : les clients par e-mail + code, les vendeurs par numéro + code WhatsApp
-- (Supabase « Send SMS Hook » → fonction send-sms → Infobip). Supabase tire et vérifie les codes.
-- Les anciens comptes « numéro + mot de passe » n'ont jamais prouvé leur numéro : `profiles.phone_verified`
-- ne passe à vrai qu'après une connexion par code WhatsApp (mark_phone_verified).
--
-- Mise en route (une fois l'envoi WhatsApp testé, voir JOURNAL.md) :
--   update public.server_flags set enabled = true where key = 'verif_numero';
-- Tant que c'est « false », les spots s'envoient comme avant.

/* ---------- Interrupteur ---------- */
create table if not exists public.server_flags (
  key text primary key,
  enabled boolean not null default false
);
alter table public.server_flags enable row level security;
revoke all on public.server_flags from public, anon, authenticated;
insert into public.server_flags (key, enabled) values ('verif_numero', false) on conflict (key) do nothing;

/* ---------- Numéro prouvé ---------- */
-- Le numéro qui a reçu le code (lisible par la personne seulement, comme le reste de son profil).
alter table public.profiles add column if not exists verified_phone text;

/**
 * Appelée par l'application juste après une connexion par code WhatsApp.
 * Vérifie, avec le jeton signé par Supabase, que la session vient bien d'un code (« otp ») et que
 * le compte est un compte « numéro » (pas d'e-mail : un code reçu par e-mail ne prouve pas un numéro).
 */
create or replace function public.mark_phone_verified()
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  v_phone text;
  v_email text;
begin
  if uid is null then raise exception 'Connexion requise'; end if;
  select u.phone, u.email into v_phone, v_email from auth.users u where u.id = uid;
  if coalesce(v_phone, '') = '' or coalesce(v_email, '') <> '' then raise exception 'NUMERO_INVALIDE'; end if;
  if not exists (select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) a where a ->> 'method' = 'otp') then
    raise exception 'CODE_REQUIS';
  end if;
  update public.profiles set phone_verified = true, verified_phone = '+' || ltrim(v_phone, '+') where id = uid;
end;
$$;
revoke all on function public.mark_phone_verified() from public, anon;
grant execute on function public.mark_phone_verified() to authenticated;

/* ---------- Envoi du spot : numéro prouvé exigé quand l'interrupteur est allumé ---------- */
do $$
declare
  v_def text := pg_get_functiondef('public.submit_spot(jsonb)'::regprocedure);
  v_anchor text := $q$if uid is null then raise exception 'Connexion requise'; end if;$q$;
begin
  if position('NUMERO_A_VERIFIER' in v_def) > 0 then return; end if;
  if position(v_anchor in v_def) = 0 then raise exception 'submit_spot : point d''insertion introuvable'; end if;
  execute replace(v_def, v_anchor, v_anchor || $q$
  if coalesce((select f.enabled from public.server_flags f where f.key = 'verif_numero'), false)
     and not coalesce((select pr.phone_verified from public.profiles pr where pr.id = uid), false) then
    raise exception 'NUMERO_A_VERIFIER';
  end if;$q$);
end $$;
