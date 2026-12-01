-- PorcHub · étape 1 : les comptes.
-- À coller dans Supabase > SQL Editor, puis « Run ». Peut être relancé sans risque.
-- Le numéro de téléphone reste dans auth.users : il n'est jamais lisible par l'application des autres.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 30),
  -- Passera à vrai seulement après un code SMS, et uniquement côté serveur.
  -- Ne pas se fier à auth.users.phone_confirmed_at pendant la phase sans SMS.
  phone_verified boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Droits explicites : on retire tout, puis on n'accorde que le nécessaire.
revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;
grant update (display_name) on table public.profiles to authenticated;

drop policy if exists "profil : lire le sien" on public.profiles;
create policy "profil : lire le sien" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "profil : modifier le sien" on public.profiles;
create policy "profil : modifier le sien" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Un profil est créé automatiquement avec chaque compte.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Comptes créés avant l'installation de ce script.
insert into public.profiles (id) select id from auth.users on conflict (id) do nothing;

-- Suppression du compte depuis l'application (exigée par Apple).
-- La fonction ne peut supprimer que la personne qui l'appelle ; son profil part avec elle.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Connexion requise';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
