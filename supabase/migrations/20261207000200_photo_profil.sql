-- PorcHub · photo de profil (client et vendeur).
-- Dossier privé « avatars » : un fichier par personne, `<son identifiant>/avatar.jpg`, 2 Mo, images seulement.
-- Chacun ne voit, n'envoie et ne retire que sa propre photo ; elle n'est montrée qu'à son propriétaire.
-- Peut être relancé sans risque.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "avatars : voir la sienne" on storage.objects;
create policy "avatars : voir la sienne" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and split_part(name, '/', 1) = (select auth.uid())::text);
drop policy if exists "avatars : envoyer la sienne" on storage.objects;
create policy "avatars : envoyer la sienne" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and name = (select auth.uid())::text || '/avatar.jpg');
drop policy if exists "avatars : remplacer la sienne" on storage.objects;
create policy "avatars : remplacer la sienne" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and name = (select auth.uid())::text || '/avatar.jpg')
  with check (bucket_id = 'avatars' and name = (select auth.uid())::text || '/avatar.jpg');
drop policy if exists "avatars : retirer la sienne" on storage.objects;
create policy "avatars : retirer la sienne" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and split_part(name, '/', 1) = (select auth.uid())::text);
