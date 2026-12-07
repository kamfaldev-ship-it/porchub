-- PorcHub · les 13 communes du district d'Abidjan : on ajoute Anyama, Bingerville et Songon aux 10 déjà acceptées.
-- La liste est écrite en dur dans trois fonctions déjà en place (les migrations passées ne changent pas) : on la remplace
-- dans leur définition actuelle. Re-lançable : si les trois communes y sont déjà, rien ne bouge ; si l'ancienne liste
-- n'est plus là, on s'arrête avec un message clair.
do $$
declare
  v_old text := $q$'Cocody', 'Yopougon', 'Marcory', 'Plateau', 'Treichville', 'Abobo', 'Koumassi', 'Port-Bouët', 'Attécoubé', 'Adjamé'$q$;
  v_new text := $q$'Cocody', 'Yopougon', 'Marcory', 'Plateau', 'Treichville', 'Abobo', 'Koumassi', 'Port-Bouët', 'Attécoubé', 'Adjamé', 'Anyama', 'Bingerville', 'Songon'$q$;
  v_fn  text;
  v_def text;
begin
  foreach v_fn in array array['public.submit_spot(jsonb)', 'public.vendor_request_identity(jsonb)', 'public.admin_communes()'] loop
    v_def := pg_get_functiondef(v_fn::regprocedure);
    if position(v_old in v_def) > 0 then
      execute replace(v_def, v_old, v_new);
    elsif position($q$'Anyama', 'Bingerville', 'Songon'$q$ in v_def) = 0 then
      raise exception '% : liste des communes introuvable', v_fn;
    end if;
  end loop;
end $$;
