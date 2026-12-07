-- PorcHub · poser à la main un code de récupération (valable 24 h), par exemple pour ta toute première
-- connexion d'administrateur, avant d'avoir un code à 4 chiffres. À lancer dans Supabase › SQL Editor.
-- Ensuite : sur l'admin web, « Première connexion ou code oublié ? », ton numéro, ce code, puis ton code à 4 chiffres.
-- L'équipe peut aussi en donner depuis l'admin (page d'un utilisateur), sans SQL.
--
-- Remplace les deux valeurs ci-dessous (numéro à 10 chiffres, code à 6 chiffres de ton choix, jamais 123456).
do $$
declare
  v_numero text := '07XXXXXXXX';
  v_code   text := 'XXXXXX';
  v_tel    text;
begin
  if v_numero !~ '^0\d{9}$' then raise exception 'Mets ton numéro à 10 chiffres dans v_numero.'; end if;
  if v_code !~ '^\d{6}$' or v_code = '123456' then raise exception 'Mets un code à 6 chiffres dans v_code (pas 123456).'; end if;
  v_tel := '225' || v_numero;
  if not exists (select 1 from auth.users where phone = v_tel) then raise exception 'Aucun compte avec ce numéro.'; end if;
  insert into public.codes_recuperation (phone, empreinte, expire, essais)
  values (v_tel, encode(extensions.digest(v_tel || ':' || v_code, 'sha256'), 'hex'), now() + interval '24 hours', 0)
  on conflict (phone) do update set empreinte = excluded.empreinte, expire = excluded.expire, essais = 0, cree = now();
  delete from public.connexion_essais where phone = v_tel;
  raise notice 'Code de récupération posé pour % (valable 24 h).', v_numero;
end $$;
