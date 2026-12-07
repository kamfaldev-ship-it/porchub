import type { SupabaseClient } from '@supabase/supabase-js';

/** Taille maximale d'une photo de profil (la même que celle du dossier côté serveur). */
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

/** Un seul fichier par personne : le dossier porte son identifiant. */
export const avatarPath = (uid: string) => `${uid}/avatar.jpg`;

/** Photo de profil, gardée dans le dossier privé « avatars ». Aucune de ces fonctions ne lève d'erreur. */
export function avatarStore(client: SupabaseClient) {
  const bucket = () => client.storage.from('avatars');
  const uid = async () => (await client.auth.getSession()).data.session?.user.id ?? null;
  return {
    /** `null` : envoyée ; sinon l'erreur. */
    async upload(data: ArrayBuffer, mime: string): Promise<unknown | null> {
      const id = await uid();
      if (!id) return new Error('pas de compte');
      return (await bucket().upload(avatarPath(id), data, { contentType: mime, upsert: true })).error;
    },
    async remove(): Promise<unknown | null> {
      const id = await uid();
      if (!id) return new Error('pas de compte');
      return (await bucket().remove([avatarPath(id)])).error;
    },
    /** Adresse de lecture (1 h), ou `null` s'il n'y a pas de photo. */
    async url(): Promise<string | null> {
      const id = await uid();
      if (!id) return null;
      // On regarde d'abord s'il y a une photo : signer un fichier absent ferait une requête en erreur à chaque ouverture.
      const { data: files } = await bucket().list(id);
      if (!files?.some((f) => `${id}/${f.name}` === avatarPath(id))) return null;
      const { data, error } = await bucket().createSignedUrl(avatarPath(id), 3600);
      return error || !data?.signedUrl ? null : data.signedUrl;
    },
  };
}
