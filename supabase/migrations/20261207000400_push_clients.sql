-- PorcHub · notifications push côté clients : nouveau spot dans ma commune, nouvelle vidéo d'un favori, favori suspendu.
-- Le téléphone indique sa commune et s'il veut les nouveautés de ses favoris (réglage dans le profil). Peut être relancé.

alter table public.push_tokens add column if not exists commune text not null default '' check (char_length(commune) <= 40);
alter table public.push_tokens add column if not exists favs boolean not null default true;

drop function if exists public.register_push_token(text, text);
create or replace function public.register_push_token(p_token text, p_platform text default '', p_commune text default '', p_favs boolean default true)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'NON_CONNECTE'; end if;
  insert into public.push_tokens (token, user_id, platform, commune, favs, updated_at)
  values (p_token, auth.uid(), coalesce(p_platform, ''), left(coalesce(p_commune, ''), 40), coalesce(p_favs, true), now())
  on conflict (token) do update set user_id = auth.uid(), platform = excluded.platform, commune = excluded.commune, favs = excluded.favs, updated_at = now();
end $$;
revoke all on function public.register_push_token(text, text, text, boolean) from public, anon;
grant execute on function public.register_push_token(text, text, text, boolean) to authenticated;

/* ---------- Qui prévenir ---------- */
-- Les personnes qui ont ce spot dans une de leurs listes de favoris et veulent les nouveautés (hors vendeur du spot).
create or replace function public.push_fans(p_spot text, p_title text, p_body text, p_data jsonb, p_exclude uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in
    select distinct l.user_id from public.libraries l
    where l.lists @> jsonb_build_array(jsonb_build_object('spotIds', jsonb_build_array(p_spot)))
      and l.user_id is distinct from p_exclude
      and exists (select 1 from public.push_tokens t where t.user_id = l.user_id and t.favs)
    limit 500
  loop
    perform public.push_enqueue(r.user_id, p_title, p_body, p_data);
  end loop;
end $$;
revoke all on function public.push_fans(text, text, text, jsonb, uuid) from public, anon, authenticated;

-- Les personnes dont le téléphone est réglé sur cette commune (hors vendeur du spot).
create or replace function public.push_commune(p_commune text, p_title text, p_body text, p_data jsonb, p_exclude uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if coalesce(p_commune, '') = '' then return; end if;
  for r in select distinct t.user_id from public.push_tokens t where t.commune = p_commune and t.user_id is distinct from p_exclude limit 500
  loop
    perform public.push_enqueue(r.user_id, p_title, p_body, p_data);
  end loop;
end $$;
revoke all on function public.push_commune(text, text, text, jsonb, uuid) from public, anon, authenticated;

/* ---------- Événements ---------- */
create or replace function public.push_sur_spot() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.owner_id is null then return null; end if;
  if new.published and not old.published then
    perform public.push_enqueue(new.owner_id, 'Ton spot est en ligne', 'Les clients le voient sur la carte.', jsonb_build_object('kind', 'spot', 'id', new.id));
    -- Première mise en ligne seulement (pas une remise en ligne après correction ou suspension).
    if old.published_at is null and not new.is_test then
      perform public.push_commune(new.commune, 'Nouveau spot à ' || new.commune, new.name || ' vient d’ouvrir sur PorcHub.', jsonb_build_object('kind', 'reply', 'id', new.id), new.owner_id);
    end if;
  elsif not new.published and new.refusal <> '' and new.refusal is distinct from old.refusal then
    perform public.push_enqueue(new.owner_id, 'Ton spot est à corriger', new.refusal, jsonb_build_object('kind', 'spot', 'id', new.id));
  end if;
  if new.suspended_at is not null and old.suspended_at is null and not new.is_test then
    perform public.push_fans(new.id, 'Un de tes favoris est indisponible', new.name || ' n’est plus visible pour le moment.', jsonb_build_object('kind', 'reply', 'id', new.id), new.owner_id);
  end if;
  return null;
end $$;
drop trigger if exists push_spot on public.spots;
create trigger push_spot after update of published, refusal, suspended_at on public.spots for each row execute function public.push_sur_spot();

create or replace function public.push_sur_video() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_name text; v_test boolean;
begin
  if new.status = old.status or new.status = 'pending' then return null; end if;
  perform public.push_enqueue(new.owner_id,
    case when new.status = 'approved' then 'Ta vidéo est publiée' else 'Une vidéo n’est pas passée' end,
    case when new.status = 'approved' then coalesce(nullif(new.caption, ''), 'Elle est prête sur ta fiche.') else coalesce(nullif(new.refusal, ''), 'Ouvre-la pour en savoir plus.') end,
    jsonb_build_object('kind', 'video', 'id', new.id::text));
  if new.status = 'approved' then
    select name, is_test into v_name, v_test from public.spots where id = new.spot_id;
    if v_name is not null and not v_test then
      perform public.push_fans(new.spot_id, 'Nouvelle vidéo chez ' || v_name, coalesce(nullif(new.caption, ''), 'Découvre-la sur la fiche.'), jsonb_build_object('kind', 'reply', 'id', new.spot_id), new.owner_id);
    end if;
  end if;
  return null;
end $$;
