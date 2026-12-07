-- La fonction « compte » tourne avec le rôle service_role. La migration précédente a retiré les droits
-- de public/anon/authenticated, mais service_role ne les avait pas non plus : on les lui donne ici.
grant execute on function public.compte_par_numero(text) to service_role;
grant select, insert, update, delete on public.codes_pin, public.connexion_essais, public.codes_recuperation to service_role;
