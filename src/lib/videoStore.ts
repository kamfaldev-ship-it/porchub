import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Stockage des vidéos. Avec `EXPO_PUBLIC_VIDEOS_URL`, tout passe par le Worker Cloudflare (R2) ;
 * sans, on garde le stockage Supabase des essais. Les appelants ne voient pas la différence.
 */
export type VideoStore = {
  /** `null` : envoyé ; sinon l'erreur. */
  upload: (path: string, data: ArrayBuffer, mime: string) => Promise<unknown | null>;
  remove: (paths: string[]) => Promise<unknown | null>;
  /** Noms des fichiers du dossier d'une personne, ou `null` si la liste est indisponible. */
  list: (folder: string) => Promise<string[] | null>;
  /** Adresse de lecture (2 h) pour chaque chemin lisible ; les autres sont absents. */
  sign: (paths: string[]) => Promise<Map<string, string>>;
};

export const videosBase = () => (process.env.EXPO_PUBLIC_VIDEOS_URL ?? '').trim().replace(/\/+$/, '');

export function videoStore(client: SupabaseClient, base = videosBase()): VideoStore {
  if (!base) {
    const bucket = () => client.storage.from('videos');
    return {
      upload: async (path, data, mime) => (await bucket().upload(path, data, { contentType: mime, upsert: false })).error,
      remove: async (paths) => (paths.length ? (await bucket().remove(paths)).error : null),
      list: async (folder) => {
        const { data } = await bucket().list(folder);
        return data ? data.map((f) => f.name) : null;
      },
      sign: async (paths) => {
        if (!paths.length) return new Map();
        const { data } = await bucket().createSignedUrls(paths, 7200);
        return new Map((data ?? []).filter((d) => d.signedUrl && !d.error).map((d) => [d.path ?? '', d.signedUrl]));
      },
    };
  }

  const token = async () => (await client.auth.getSession()).data.session?.access_token ?? '';
  const post = async (route: string, body: unknown) => {
    const r = await fetch(`${base}/${route}`, { method: 'POST', headers: { authorization: `Bearer ${await token()}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return r.ok ? ((await r.json().catch(() => null)) as Record<string, any> | null) : null;
  };
  return {
    upload: async (path, data, mime) => {
      const r = await fetch(`${base}/v/${path}`, { method: 'PUT', headers: { authorization: `Bearer ${await token()}`, 'content-type': mime }, body: data });
      return r.ok ? null : Object.assign(new Error(`video ${r.status}`), { status: r.status });
    },
    remove: async (paths) => (paths.length && !(await post('delete', { paths })) ? new Error('video delete') : null),
    list: async (folder) => {
      const r = await post('list', { prefix: folder });
      return Array.isArray(r?.names) ? r.names : null;
    },
    sign: async (paths) => {
      const r = paths.length ? await post('sign', { paths }) : null;
      return new Map(Object.entries((r?.urls ?? {}) as Record<string, string>));
    },
  };
}
