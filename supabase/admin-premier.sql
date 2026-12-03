-- PorcHub · devenir le premier administrateur.
-- 1. Crée d'abord ton compte dans l'application (numéro + mot de passe).
-- 2. Remplace 0700000000 ci-dessous par ton numéro (10 chiffres, sans +225), puis « Run ».
-- Ensuite, les autres membres s'ajoutent depuis la page Paramètres de l'administration.

do $$
declare
  numero text := '0767568549';
  compte uuid;
begin
  select u.id into compte from auth.users u where ltrim(u.phone, '+') = '225' || numero;
  if compte is null then raise exception 'Aucun compte PorcHub avec le numéro %', numero; end if;
  insert into public.admins (user_id, role) values (compte, 'admin') on conflict (user_id) do update set role = 'admin';
  raise notice 'C''est fait : % est administrateur.', numero;
end;
$$;
