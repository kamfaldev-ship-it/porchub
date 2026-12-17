/**
 * Comptes par numéro, sans code envoyé (décision du 5 décembre 2026) :
 *   - clients : prénom + numéro (saisi deux fois). Le compte est tenu par le secret de ce téléphone (secret.ts) :
 *     la personne reste connectée, sans rien à retenir ;
 *   - vendeurs et équipe : numéro + code à 4 chiffres, vérifié par la fonction « compte » (blocage après 5 erreurs) ;
 *   - autre téléphone ou code oublié : code de récupération à 6 chiffres donné par l'équipe.
 * Voir supabase/functions/compte et la migration 20261206000000_connexion_numero.sql.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { avatarStore } from '@/lib/avatarStore';
import { videoStore } from '@/lib/videoStore';
import { deviceSecret } from './secret';

/** `raison` dit quoi proposer : se connecter en vendeur, récupérer le compte, choisir un code… */
export type Result = { ok: true } | { ok: false; message: string; raison?: Raison };
export type Raison = 'vendeur' | 'autre-telephone' | 'bloque' | 'code-requis' | 'inconnu' | 'pas-de-code' | 'code-whatsapp' | 'code-expire';

/** Numéro à 10 chiffres. */
export type AccountId = string;

/** Réponse à « envoie-moi un code » : `envoye: false` = le serveur ne demande pas de code (rien n'est parti). */
export type Envoi = { ok: true; envoye: boolean } | { ok: false; message: string; raison?: Raison; vendeur?: boolean };

export type AuthBackend = {
  /** `false` : mode test, rien ne part au serveur. */
  online: boolean;
  /**
   * Code à 6 chiffres reçu sur WhatsApp, pour prouver le numéro : à la création d'un compte ('creation') ou pour
   * retrouver son compte sur un nouveau téléphone ('recuperation').
   */
  demanderCode: (numero: AccountId, contexte: 'creation' | 'recuperation') => Promise<Envoi>;
  /** Le code WhatsApp est-il en service sur le serveur ? (`false` aussi si on n'a pas pu le savoir.) */
  codeWhatsappActif: () => Promise<boolean>;
  /** Client : se connecte sur ce téléphone, ou crée le compte (`otp` : le code WhatsApp, s'il a été demandé). */
  client: (numero: AccountId, prenom: string, otp?: string) => Promise<Result>;
  /** Client : connexion par le numéro seul, si ce téléphone tient déjà le compte (sinon : récupération). */
  clientConnexion: (numero: AccountId) => Promise<Result>;
  vendeurCreer: (numero: AccountId, prenom: string, code: string, otp?: string) => Promise<Result>;
  vendeurConnexion: (numero: AccountId, code: string) => Promise<Result>;
  /** Personne connectée : crée ou change son code à 4 chiffres. */
  definirCode: (code: string) => Promise<Result>;
  /** Le compte connecté a-t-il un code vendeur ? `null` : pas pu le savoir. */
  aUnCode: () => Promise<boolean | null>;
  /**
   * Retrouver son compte sur un nouveau téléphone, avec le code reçu sur WhatsApp (`via: 'whatsapp'`) ou celui donné
   * par l'équipe (`via: 'equipe'`). `code` (4 chiffres) obligatoire pour un compte vendeur.
   */
  recuperer: (numero: AccountId, preuve: string, code?: string, via?: 'whatsapp' | 'equipe') => Promise<Result>;
  /** Équipe : donne un code de récupération pour ce compte. */
  codeRecuperation: (userId: string) => Promise<{ ok: true; code: string; expire: string } | { ok: false; message: string }>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<Result>;
  /** Prénom enregistré, ou `null` s'il n'a pas pu être lu. */
  loadName: () => Promise<string | null>;
  saveName: (name: string) => Promise<Result>;
  /** Prévient à chaque connexion ou déconnexion (numéro à 10 chiffres, ou `null`). */
  watch: (listener: (id: AccountId | null) => void) => () => void;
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
  if (error.status === 429 || /rate.?limit/i.test(error.code ?? '')) return 'Trop d’essais. Attends quelques minutes.';
  if (error.code === 'phone_provider_disabled') return 'La connexion par numéro n’est pas activée dans Supabase.';
  if (error.name === 'AuthRetryableFetchError' || error.name === 'FunctionsFetchError' || /fetch|network/i.test(error.message ?? '')) return NETWORK;
  return GENERIC;
}

/** Réponses de la fonction « compte ». */
export function refusal(erreur: string, extra: { restants?: number; definitif?: boolean; jusqua?: string; secondes?: number; expire?: boolean } = {}): Result {
  const r = (message: string, raison?: Raison): Result => ({ ok: false, message, raison });
  switch (erreur) {
    case 'NUMERO_PRIS':
      return r('Ce numéro a déjà un compte.');
    case 'CODE_FAUX':
      return r(extra.restants === 1 ? 'Code incorrect. Encore 1 essai avant une pause de 15 minutes.' : `Code incorrect. Encore ${extra.restants ?? 'quelques'} essais.`);
    case 'BLOQUE':
      return r(extra.definitif ? 'Trop d’erreurs : ce compte est bloqué. Écris-nous sur WhatsApp pour le débloquer.' : 'Trop d’erreurs. Réessaie dans 15 minutes, ou écris-nous sur WhatsApp.', 'bloque');
    case 'NUMERO_INCONNU':
      return r('Aucun compte avec ce numéro. Crée ton compte vendeur.', 'inconnu');
    case 'PAS_DE_CODE':
      return r('Ce numéro a un compte client, sans code vendeur. Connecte-toi d’abord en client, puis ouvre l’espace vendeur.', 'pas-de-code');
    case 'CODE_SIMPLE':
      return r('Ce code est trop facile à deviner (1234, 0000…). Choisis-en un autre.');
    case 'CODE_REQUIS':
      return r('C’est un compte vendeur : choisis aussi ton nouveau code à 4 chiffres.', 'code-requis');
    case 'RECUP_FAUX':
      return r('Code de récupération incorrect ou expiré. Demande-en un nouveau sur WhatsApp.');
    case 'ADMIN_REFUSE':
      return r('Réservé à l’équipe.');
    case 'OTP_REQUIS':
      return r('Entre le code reçu sur WhatsApp.', 'code-whatsapp');
    case 'OTP_FAUX':
      return r(extra.expire ? 'Ce code a expiré. Demande-en un nouveau.' : extra.restants ? `Code incorrect. Encore ${extra.restants} ${extra.restants === 1 ? 'essai' : 'essais'}.` : 'Code incorrect. Demande-en un nouveau.', extra.expire || !extra.restants ? 'code-expire' : undefined);
    case 'ATTENDRE':
      return r(`Patiente ${extra.secondes ?? 30} secondes avant de redemander un code.`);
    case 'TROP_ENVOIS':
      return r('Trop de codes demandés pour ce numéro. Réessaie dans une heure, ou écris-nous sur WhatsApp.');
    case 'ENVOI_ECHEC':
      return r('Le code n’a pas pu partir sur WhatsApp. Vérifie ton numéro et réessaie dans un instant.');
    case 'DONNEES':
      return r('Vérifie ce que tu as tapé.');
  }
  return r(GENERIC);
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

  /** Connexion Supabase avec le mot de passe du compte (secret du téléphone, ou mot rendu par la fonction). */
  const connect = async (numero: string, password: string) => {
    const { data, error } = await client.auth.signInWithPassword({ phone: toInternational(numero), password });
    if (error && error.code !== 'invalid_credentials' && error.status !== 400) throw error;
    return !!data.session;
  };

  /** Appel de la fonction « compte » ; une réponse refusée devient un message. */
  type Reponse = { ok: true; [k: string]: unknown } | { ok: false; erreur: string; vendeur?: boolean; result: Result };
  const call = async (body: Record<string, unknown>): Promise<Reponse> => {
    const { data, error } = await client.functions.invoke('compte', { body });
    if (!error) return data as Reponse;
    const response = (error as { context?: Response }).context;
    const payload = response && typeof response.json === 'function' ? await response.json().catch(() => null) : null;
    if (!payload || typeof payload.erreur !== 'string') throw error;
    return { ok: false, erreur: payload.erreur, vendeur: payload.vendeur === true, result: refusal(payload.erreur, payload) };
  };

  const saveName = async (name: string): Promise<Result> => {
    const id = await userId();
    if (!id) return fail({});
    // `select` : sans lui, une écriture qui ne touche aucune ligne passerait pour une réussite.
    const { data, error } = await client.from('profiles').update({ display_name: name }).eq('id', id).select('id');
    if (error) return fail(error);
    return data?.length ? ok : fail({});
  };

  return {
    online: true,
    async codeWhatsappActif() {
      try {
        const r = await call({ action: 'otp_statut' });
        return r.ok && r.actif === true;
      } catch {
        return false;
      }
    },
    async demanderCode(numero, contexte) {
      try {
        const r = await call({ action: 'otp_envoyer', numero, contexte });
        if (r.ok) return { ok: true, envoye: r.envoye === true };
        if (r.erreur === 'NUMERO_PRIS') {
          return r.vendeur
            ? { ok: false, message: 'Ce numéro a un compte vendeur. Connecte-toi avec ton code à 4 chiffres.', raison: 'vendeur', vendeur: true }
            : { ok: false, message: 'Ce numéro a déjà un compte, sur un autre téléphone.', raison: 'autre-telephone' };
        }
        if (r.erreur === 'NUMERO_INCONNU') return { ok: false, message: 'Aucun compte avec ce numéro. Crée ton compte.', raison: 'inconnu' };
        const { message, raison } = r.result as { message: string; raison?: Raison };
        return { ok: false, message, raison };
      } catch (error) {
        return { ok: false, message: errorMessage(error as Failure) };
      }
    },
    client: (numero, prenom, otp) =>
      safely(async () => {
        const secret = await deviceSecret();
        // Déjà un compte sur ce téléphone : on se reconnecte.
        if (await connect(numero, secret)) {
          await saveName(prenom);
          return ok;
        }
        const r = await call({ action: 'client_creer', numero, prenom, secret, ...(otp ? { otp } : {}) });
        if (!r.ok) {
          if (r.erreur === 'NUMERO_PRIS') {
            return r.vendeur
              ? { ok: false, message: 'Ce numéro a un compte vendeur. Connecte-toi avec ton code à 4 chiffres.', raison: 'vendeur' }
              : { ok: false, message: 'Ce numéro a déjà un compte, sur un autre téléphone.', raison: 'autre-telephone' };
          }
          return r.result;
        }
        return (await connect(numero, secret)) ? ok : fail({});
      }),
    clientConnexion: (numero) =>
      safely(async () => {
        if (await connect(numero, await deviceSecret())) return ok;
        // Compte tenu par un autre téléphone, compte vendeur, ou aucun compte : sans code, on ne le dit pas (pas de fuite sur les numéros).
        return { ok: false, message: 'Ce numéro n’est pas reconnu sur ce téléphone. Compte sur un autre téléphone ? Utilise un code de récupération. Sinon, crée ton compte. Vendeur ? Connecte-toi avec ton code.', raison: 'autre-telephone' };
      }),
    vendeurCreer: (numero, prenom, code, otp) =>
      safely(async () => {
        const r = await call({ action: 'vendeur_creer', numero, prenom, code, ...(otp ? { otp } : {}) });
        if (!r.ok) return r.result;
        return (await connect(numero, String(r.mot))) ? ok : fail({});
      }),
    vendeurConnexion: (numero, code) =>
      safely(async () => {
        const r = await call({ action: 'vendeur_connexion', numero, code });
        if (!r.ok) return r.result;
        return (await connect(numero, String(r.mot))) ? ok : fail({});
      }),
    definirCode: (code) =>
      safely(async () => {
        const r = await call({ action: 'definir_code', code });
        return r.ok ? ok : r.result;
      }),
    async aUnCode() {
      try {
        const { data, error } = await client.rpc('a_un_code');
        return error ? null : data === true;
      } catch {
        return null;
      }
    },
    recuperer: (numero, preuve, code, via = 'equipe') =>
      safely(async () => {
        const secret = await deviceSecret();
        const r = await call({ action: 'recuperer', numero, ...(via === 'whatsapp' ? { otp: preuve } : { recup: preuve }), ...(code ? { code } : { secret }) });
        if (!r.ok) return r.result;
        return (await connect(numero, r.mot ? String(r.mot) : secret)) ? ok : fail({});
      }),
    async codeRecuperation(userId) {
      try {
        const r = await call({ action: 'admin_recuperation', utilisateur: userId });
        if (!r.ok) return { ok: false, message: (r.result as { message: string }).message };
        return { ok: true, code: String(r.code), expire: String(r.expire) };
      } catch (error) {
        return { ok: false, message: errorMessage(error as Failure) };
      }
    },
    async signOut() {
      // « local » : la déconnexion de ce téléphone marche aussi sans réseau.
      await client.auth.signOut({ scope: 'local' }).catch(() => {});
    },
    deleteAccount: () =>
      safely(async () => {
        // Les fichiers vidéo ne partent pas avec le compte : on les retire d'abord.
        const id = await userId();
        if (id) {
          const store = videoStore(client);
          const names = await store.list(id);
          if (names?.length) {
            const removed = await store.remove(names.map((name) => `${id}/${name}`));
            if (removed) return fail(removed as Failure);
          }
          // La photo de profil non plus ne part pas toute seule avec le compte (absente : rien à faire).
          await avatarStore(client).remove().catch(() => null);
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
    saveName: (name) => safely(() => saveName(name)),
    watch(listener) {
      const { data } = client.auth.onAuthStateChange((_event, session) => {
        // Rien d'asynchrone ici : appeler Supabase depuis ce rappel peut le bloquer.
        listener(session ? fromInternational(session.user.phone) : null);
      });
      return () => data.subscription.unsubscribe();
    },
  };
}

/** Mode test, quand Supabase n'est pas relié : tout reste sur le téléphone (codes vendeurs gardés en mémoire). */
const localCodes = new Map<string, string>();
let localSession: string | null = null;
const badCode = (code: string) => !/^\d{4}$/.test(code);
const easy = (code: string) => { const d = [...code].map(Number); const st = d.slice(1).map((x, i) => x - d[i]); return [0, 1, -1].some((v) => st.every((p) => p === v)); };
/** Mode test : un code est « demandé » sans rien envoyer ; le bon code est toujours 123456. */
export const LOCAL_OTP = '123456';
const badOtp = (otp: string | undefined) => (otp === undefined ? null : otp === LOCAL_OTP ? null : refusal('OTP_FAUX', { restants: 4 }));
export const localBackend: AuthBackend = {
  online: false,
  demanderCode: async () => ({ ok: true, envoye: false }),
  codeWhatsappActif: async () => false,
  client: async (numero, _prenom, otp) => {
    const bad = badOtp(otp);
    if (bad) return bad;
    if (localCodes.has(numero)) return { ok: false, message: 'Ce numéro a un compte vendeur. Connecte-toi avec ton code à 4 chiffres.', raison: 'vendeur' };
    localSession = numero;
    return ok;
  },
  clientConnexion: async (numero) => {
    if (localCodes.has(numero)) return { ok: false, message: 'Ce numéro a un compte vendeur. Connecte-toi avec ton code à 4 chiffres.', raison: 'vendeur' };
    localSession = numero;
    return ok;
  },
  vendeurCreer: async (numero, _prenom, code, otp) => {
    const bad = badOtp(otp);
    if (bad) return bad;
    if (badCode(code)) return refusal('DONNEES');
    if (easy(code)) return refusal('CODE_SIMPLE');
    localCodes.set(numero, code);
    localSession = numero;
    return ok;
  },
  vendeurConnexion: async (numero, code) => {
    // Mode test : un numéro jamais vu accepte n'importe quel code à 4 chiffres.
    if (badCode(code) || (localCodes.has(numero) && localCodes.get(numero) !== code)) return refusal('CODE_FAUX', { restants: 4 });
    localCodes.set(numero, code);
    localSession = numero;
    return ok;
  },
  definirCode: async (code) => {
    if (badCode(code)) return refusal('DONNEES');
    if (localSession) localCodes.set(localSession, code);
    return ok;
  },
  aUnCode: async () => (localSession ? localCodes.has(localSession) : false),
  recuperer: async (numero, recup, code, via = 'equipe') => {
    if (!/^\d{6}$/.test(recup)) return refusal(via === 'whatsapp' ? 'OTP_FAUX' : 'RECUP_FAUX');
    if (code) localCodes.set(numero, code);
    localSession = numero;
    return ok;
  },
  codeRecuperation: async () => ({ ok: true, code: '123456', expire: new Date(Date.now() + 864e5).toISOString() }),
  signOut: async () => { localSession = null; },
  deleteAccount: async () => ok,
  loadName: async () => null,
  saveName: async () => ok,
  watch: () => () => {},
};
