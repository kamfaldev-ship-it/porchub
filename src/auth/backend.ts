/** Comptes : numéro + mot de passe, sans SMS pour l'instant. */
import type { SupabaseClient } from '@supabase/supabase-js';

export const MIN_PASSWORD = 8;
export const MAX_PASSWORD = 72;

export type Result = { ok: true } | { ok: false; message: string };

export type AuthBackend = {
  /** `false` : mode test, rien n'est vérifié ni envoyé. */
  online: boolean;
  signUp: (phone: string, password: string) => Promise<Result>;
  signIn: (phone: string, password: string) => Promise<Result>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<Result>;
  /** Prénom enregistré, ou `null` s'il n'a pas pu être lu. */
  loadName: () => Promise<string | null>;
  saveName: (name: string) => Promise<Result>;
  /** Prévient à chaque connexion ou déconnexion (numéro à 10 chiffres, ou `null`). */
  watch: (listener: (phone: string | null) => void) => () => void;
};

/* En Côte d'Ivoire le 0 initial fait partie du numéro : +225 07… */
export const toInternational = (digits: string) => `+225${digits}`;
export const fromInternational = (phone: string | undefined) => {
  const digits = (phone ?? '').replace(/\D/g, '');
  return /^2250\d{9}$/.test(digits) ? digits.slice(3) : null;
};

const NETWORK = 'Pas de réponse du serveur. Vérifie ta connexion et réessaie.';
const GENERIC = 'Ça n’a pas marché. Réessaie dans un instant.';

type Failure = { code?: string; status?: number; name?: string; message?: string };

export function errorMessage(error: Failure) {
  switch (error.code) {
    case 'invalid_credentials':
      return 'Numéro ou mot de passe incorrect.';
    case 'user_already_exists':
    case 'phone_exists':
      return 'Un compte existe déjà avec ce numéro. Connecte-toi.';
    case 'weak_password':
      return 'Mot de passe trop faible. Choisis-en un plus long et moins évident.';
    case 'over_request_rate_limit':
    case 'over_sms_send_rate_limit':
      return 'Trop d’essais. Attends quelques minutes.';
    case 'signup_disabled':
      return 'Les inscriptions sont fermées pour le moment.';
    case 'phone_provider_disabled':
      return 'La connexion par téléphone n’est pas activée dans Supabase.';
    case 'phone_not_confirmed':
      return 'La confirmation par SMS est encore activée dans Supabase.';
  }
  if (error.status === 429) return 'Trop d’essais. Attends quelques minutes.';
  if (error.name === 'AuthRetryableFetchError' || /fetch|network/i.test(error.message ?? '')) return NETWORK;
  return GENERIC;
}

const ok: Result = { ok: true };
const fail = (error: Failure): Result => ({ ok: false, message: errorMessage(error) });

/** Aucune exception ne doit laisser un bouton bloqué : tout devient un message. */
const safely = async (work: () => Promise<Result>) => {
  try {
    return await work();
  } catch (error) {
    return fail(error as Failure);
  }
};

export function supabaseBackend(client: SupabaseClient): AuthBackend {
  const userId = async () => (await client.auth.getSession()).data.session?.user.id;
  return {
    online: true,
    signUp: (phone, password) =>
      safely(async () => {
        const { data, error } = await client.auth.signUp({ phone: toInternational(phone), password });
        if (error) return fail(error);
        // Sans session, Supabase attend un code SMS : la confirmation n'a pas été désactivée.
        return data.session ? ok : fail({ code: 'phone_not_confirmed' });
      }),
    signIn: (phone, password) =>
      safely(async () => {
        const { error } = await client.auth.signInWithPassword({ phone: toInternational(phone), password });
        return error ? fail(error) : ok;
      }),
    async signOut() {
      // « local » : la déconnexion de ce téléphone marche aussi sans réseau.
      await client.auth.signOut({ scope: 'local' }).catch(() => {});
    },
    deleteAccount: () =>
      safely(async () => {
        // Les fichiers vidéo ne partent pas avec le compte : on les retire d'abord.
        const id = await userId();
        if (id) {
          const bucket = client.storage.from('videos');
          const { data } = await bucket.list(id);
          if (data?.length) {
            const removed = await bucket.remove(data.map((f) => `${id}/${f.name}`));
            if (removed.error) return fail(removed.error);
          }
        }
        const { error } = await client.rpc('delete_my_account');
        if (error) return fail(error);
        await client.auth.signOut({ scope: 'local' }).catch(() => {});
        return ok;
      }),
    async loadName() {
      try {
        const id = await userId();
        if (!id) return null;
        const { data, error } = await client.from('profiles').select('display_name').eq('id', id).maybeSingle();
        return error ? null : (data?.display_name ?? null);
      } catch {
        return null;
      }
    },
    saveName: (name) =>
      safely(async () => {
        const id = await userId();
        if (!id) return fail({});
        // `select` : sans lui, une écriture qui ne touche aucune ligne passerait pour une réussite.
        const { data, error } = await client.from('profiles').update({ display_name: name }).eq('id', id).select('id');
        if (error) return fail(error);
        return data?.length ? ok : fail({});
      }),
    watch(listener) {
      const { data } = client.auth.onAuthStateChange((_event, session) => {
        // Rien d'asynchrone ici : appeler Supabase depuis ce rappel peut le bloquer.
        listener(session ? fromInternational(session.user.phone) : null);
      });
      return () => data.subscription.unsubscribe();
    },
  };
}

/** Mode test, quand Supabase n'est pas relié : tout reste sur le téléphone. */
export const localBackend: AuthBackend = {
  online: false,
  signUp: async () => ok,
  signIn: async () => ok,
  signOut: async () => {},
  deleteAccount: async () => ok,
  loadName: async () => null,
  saveName: async () => ok,
  watch: () => () => {},
};
