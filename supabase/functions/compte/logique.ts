/**
 * Logique de la fonction « compte » (connexion par numéro, sans code envoyé), sans dépendance à Deno :
 * testée par Jest (__tests__/compte-fonction.test.ts), branchée sur Supabase dans index.ts.
 *
 * Clients : le compte est tenu par un secret aléatoire gardé sur le téléphone (mot de passe Supabase).
 * Numéro prouvé : quand l'interrupteur `otp_inscription` est allumé, la création d'un compte (client ou vendeur) et la
 * récupération sur un nouveau téléphone demandent un code à 6 chiffres reçu sur WhatsApp (VerifyWay). Le code est créé et
 * vérifié ici (empreinte en base, 10 min, 5 essais, 1 envoi par minute, 5 par heure) ; VerifyWay ne fait que le livrer.
 * Vendeurs et équipe : code à 4 chiffres. Seule son empreinte est gardée ; à chaque connexion réussie, le mot de
 * passe Supabase du compte est remplacé par un mot aléatoire rendu au téléphone, qui se connecte avec. Le code à
 * 4 chiffres ne sert donc jamais de mot de passe : il ne peut être essayé qu'ici, avec blocage.
 */

export type Essais = { echecs: number; bloque_jusqua: string | null };
export type Recup = { empreinte: string; expire: string; essais: number };
export type Otp = { empreinte: string; expire: string; essais: number; envoye: string; envois: number; fenetre: string };
export type EnvoiOtp = { ok: true } | { ok: false; raison: 'attendre' | 'solde' | 'limite' | 'echec'; message?: string };

export type Deps = {
  poivre: string;
  maintenant: () => Date;
  aleatoire: (n: number) => Uint8Array;
  /** Compte d'un numéro au format Supabase (225XXXXXXXXXX). */
  compte: (phone225: string) => Promise<string | null>;
  creer: (phone225: string, motDePasse: string, prenom: string) => Promise<string>;
  motDePasse: (id: string, motDePasse: string) => Promise<void>;
  lirePin: (id: string) => Promise<{ empreinte: string; sel: string } | null>;
  ecrirePin: (id: string, empreinte: string, sel: string) => Promise<void>;
  lireEssais: (phone225: string) => Promise<Essais | null>;
  ecrireEssais: (phone225: string, e: Essais) => Promise<void>;
  lireRecup: (phone225: string) => Promise<Recup | null>;
  ecrireRecup: (phone225: string, r: Recup & { cree_par: string }) => Promise<void>;
  essaiRecup: (phone225: string, essais: number) => Promise<void>;
  effacerRecup: (phone225: string) => Promise<void>;
  /** Personne connectée d'après son jeton, ou null. */
  utilisateur: (jeton: string) => Promise<{ id: string; phone225: string | null } | null>;
  /** Rôle dans l'équipe (admin, moderator, reader) ou null. */
  role: (id: string) => Promise<string | null>;
  telephone: (id: string) => Promise<string | null>;
  journal: (adminId: string, action: string, cible: string, detail: string) => Promise<void>;
  /** Interrupteur `otp_inscription` : le code WhatsApp est-il demandé ? */
  otpActif: () => Promise<boolean>;
  lireOtp: (phone225: string) => Promise<Otp | null>;
  ecrireOtp: (phone225: string, o: Otp) => Promise<void>;
  effacerOtp: (phone225: string) => Promise<void>;
  /** Envoie le code par WhatsApp (VerifyWay). */
  envoyerOtp: (phone225: string, code: string) => Promise<EnvoiOtp>;
  /** Marque le numéro du compte comme prouvé (profiles.phone_verified). */
  marquerVerifie: (id: string, phone225: string) => Promise<void>;
};

export type Reponse = { status: number; body: Record<string, unknown> };
const ok = (body: Record<string, unknown> = {}): Reponse => ({ status: 200, body: { ok: true, ...body } });
const non = (erreur: string, extra: Record<string, unknown> = {}, status = 400): Reponse => ({ status, body: { ok: false, erreur, ...extra } });

export const ECHECS_AVANT_PAUSE = 5;
export const ECHECS_AVANT_BLOCAGE = 10;
export const PAUSE_MINUTES = 15;
export const RECUP_HEURES = 24;
export const RECUP_ESSAIS = 5;
export const OTP_MINUTES = 10;
export const OTP_ESSAIS = 5;
export const OTP_RENVOI_SECONDES = 60;
export const OTP_ENVOIS_PAR_HEURE = 5;

const estNumero = (t: unknown): t is string => typeof t === 'string' && /^0\d{9}$/.test(t);
const estCode = (t: unknown): t is string => typeof t === 'string' && /^\d{4}$/.test(t);
const estOtp = (t: unknown): t is string => typeof t === 'string' && /^\d{6}$/.test(t);
const estSecret = (t: unknown): t is string => typeof t === 'string' && /^[A-Za-z0-9_-]{32,128}$/.test(t);
const vers225 = (numero: string) => `225${numero}`;

/** Codes trop faciles à deviner, refusés à la création : 0000, 1111…, 1234, 4321, 0123… */
export function codeTropSimple(code: string) {
  const d = [...code].map(Number);
  const pas = d.slice(1).map((x, i) => x - d[i]);
  return pas.every((p) => p === 0) || pas.every((p) => p === 1) || pas.every((p) => p === -1);
}

export function prenomPropre(t: unknown) {
  if (typeof t !== 'string') return null;
  const p = t.replace(/\s+/g, ' ').trim();
  return p.length >= 1 && p.length <= 30 ? p : null;
}

const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const b64url = (b: Uint8Array) => {
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

/** PBKDF2-SHA256, 100 000 tours, avec le sel du compte et le poivre de la fonction (secret COMPTE_POIVRE). */
export async function empreinte(valeur: string, sel: string, poivre: string) {
  const cle = await crypto.subtle.importKey('raw', new TextEncoder().encode(`${valeur}:${poivre}`), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(sel), iterations: 100_000 }, cle, 256);
  return hex(bits);
}

/** Code de récupération : SHA-256 de « 225XXXXXXXXXX:code », pour que l'équipe puisse aussi en poser un en SQL
 *  (supabase/code-recuperation.sql). Il expire en 24 h, 5 essais au plus, et la table n'est lisible par personne. */
export async function empreinteRecup(tel: string, code: string) {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${tel}:${code}`)));
}

/** Code WhatsApp : SHA-256 de « 225XXXXXXXXXX:otp:code:poivre ». Courte durée de vie, 5 essais, table illisible : suffisant. */
export async function empreinteOtp(tel: string, code: string, poivre: string) {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${tel}:otp:${code}:${poivre}`)));
}

/** Comparaison à temps constant. */
const pareil = (a: string, b: string) => a.length === b.length && [...a].reduce((acc, c, i) => acc | (c.charCodeAt(0) ^ b.charCodeAt(i)), 0) === 0;

export async function traiter(action: string, corps: Record<string, unknown>, jeton: string | null, d: Deps): Promise<Reponse> {
  const motAleatoire = () => b64url(d.aleatoire(32));

  const poserCode = async (id: string, code: string) => {
    const sel = hex(d.aleatoire(16));
    await d.ecrirePin(id, await empreinte(code, sel, d.poivre), sel);
  };

  /** Contrôle le code WhatsApp d'un numéro. `null` : bon code. Sinon la réponse à rendre. Ne consomme pas le code. */
  const controlerOtp = async (tel: string, code: unknown): Promise<Reponse | null> => {
    if (code === undefined || code === null || code === '') return non('OTP_REQUIS', {}, 409);
    if (!estOtp(code)) return non('DONNEES');
    const o = await d.lireOtp(tel);
    if (!o || new Date(o.expire) <= d.maintenant()) return non('OTP_FAUX', { expire: true }, 401);
    if (!pareil(await empreinteOtp(tel, code, d.poivre), o.empreinte)) {
      // Au dernier essai, le code est périmé mais la ligne reste : les compteurs d'envoi (60 s, 5 par heure) ne repartent pas à zéro.
      await d.ecrireOtp(tel, { ...o, essais: o.essais + 1, expire: o.essais + 1 >= OTP_ESSAIS ? d.maintenant().toISOString() : o.expire });
      return non('OTP_FAUX', { restants: Math.max(OTP_ESSAIS - o.essais - 1, 0) }, 401);
    }
    return null;
  };

  switch (action) {
    /* L'app demande si le code WhatsApp est en service (pour choisir comment proposer la récupération). */
    case 'otp_statut':
      return ok({ actif: await d.otpActif() });

    /* Code WhatsApp : demande d'un code pour ce numéro (création d'un compte, ou récupération sur un nouveau téléphone). */
    case 'otp_envoyer': {
      if (!estNumero(corps.numero) || (corps.contexte !== 'creation' && corps.contexte !== 'recuperation')) return non('DONNEES');
      const tel = vers225(corps.numero);
      if (!(await d.otpActif())) return ok({ envoye: false });
      const id = await d.compte(tel);
      if (corps.contexte === 'creation' && id) return non('NUMERO_PRIS', { vendeur: !!(await d.lirePin(id)) }, 409);
      if (corps.contexte === 'recuperation' && !id) return non('NUMERO_INCONNU', {}, 404);
      const maintenant = d.maintenant();
      const avant = await d.lireOtp(tel);
      if (avant) {
        const depuis = (maintenant.getTime() - new Date(avant.envoye).getTime()) / 1000;
        if (depuis < OTP_RENVOI_SECONDES) return non('ATTENDRE', { secondes: Math.ceil(OTP_RENVOI_SECONDES - depuis) }, 429);
      }
      const dansLHeure = avant && maintenant.getTime() - new Date(avant.fenetre).getTime() < 36e5;
      if (dansLHeure && avant.envois >= OTP_ENVOIS_PAR_HEURE) return non('TROP_ENVOIS', {}, 429);
      const code = String(new DataView(d.aleatoire(4).buffer).getUint32(0) % 1_000_000).padStart(6, '0');
      await d.ecrireOtp(tel, {
        empreinte: await empreinteOtp(tel, code, d.poivre),
        expire: new Date(maintenant.getTime() + OTP_MINUTES * 6e4).toISOString(),
        essais: 0,
        envoye: maintenant.toISOString(),
        envois: dansLHeure ? avant.envois + 1 : 1,
        fenetre: dansLHeure ? avant.fenetre : maintenant.toISOString(),
      });
      const envoi = await d.envoyerOtp(tel, code);
      if (!envoi.ok) {
        // Le code n'est pas parti : on remet l'état d'avant, pour ne pas faire payer cet échec à la personne.
        if (avant) await d.ecrireOtp(tel, avant);
        else await d.effacerOtp(tel);
        if (envoi.raison === 'attendre') return non('ATTENDRE', { secondes: 30 }, 429);
        return non('ENVOI_ECHEC', {}, 502);
      }
      return ok({ envoye: true, minutes: OTP_MINUTES });
    }

    /* Client : prénom + numéro (saisi deux fois dans l'app) + secret du téléphone. */
    case 'client_creer': {
      const prenom = prenomPropre(corps.prenom);
      if (!estNumero(corps.numero) || !prenom || !estSecret(corps.secret)) return non('DONNEES');
      const tel = vers225(corps.numero);
      const id = await d.compte(tel);
      if (id) return non('NUMERO_PRIS', { vendeur: !!(await d.lirePin(id)) }, 409);
      const prouve = await d.otpActif();
      if (prouve) {
        const refus = await controlerOtp(tel, corps.otp);
        if (refus) return refus;
      }
      const nouveau = await d.creer(tel, corps.secret, prenom);
      if (prouve) {
        await d.effacerOtp(tel);
        await d.marquerVerifie(nouveau, tel);
      }
      return ok();
    }

    /* Vendeur : prénom + numéro + code à 4 chiffres. */
    case 'vendeur_creer': {
      const prenom = prenomPropre(corps.prenom);
      if (!estNumero(corps.numero) || !prenom || !estCode(corps.code)) return non('DONNEES');
      if (codeTropSimple(corps.code)) return non('CODE_SIMPLE');
      const tel = vers225(corps.numero);
      if (await d.compte(tel)) return non('NUMERO_PRIS', {}, 409);
      const prouve = await d.otpActif();
      if (prouve) {
        const refus = await controlerOtp(tel, corps.otp);
        if (refus) return refus;
      }
      const mot = motAleatoire();
      const id = await d.creer(tel, mot, prenom);
      await poserCode(id, corps.code);
      if (prouve) {
        await d.effacerOtp(tel);
        await d.marquerVerifie(id, tel);
      }
      return ok({ mot });
    }

    case 'vendeur_connexion': {
      if (!estNumero(corps.numero) || !estCode(corps.code)) return non('DONNEES');
      const tel = vers225(corps.numero);
      const maintenant = d.maintenant();
      const essais = (await d.lireEssais(tel)) ?? { echecs: 0, bloque_jusqua: null };
      if (essais.bloque_jusqua && new Date(essais.bloque_jusqua) > maintenant) {
        return non('BLOQUE', { jusqua: essais.bloque_jusqua, definitif: essais.echecs >= ECHECS_AVANT_BLOCAGE }, 423);
      }
      const id = await d.compte(tel);
      if (!id) return non('NUMERO_INCONNU', {}, 404);
      const pin = await d.lirePin(id);
      if (!pin) return non('PAS_DE_CODE', {}, 409);
      if (!pareil(await empreinte(corps.code, pin.sel, d.poivre), pin.empreinte)) {
        const echecs = essais.echecs + 1;
        let bloque: string | null = null;
        if (echecs >= ECHECS_AVANT_BLOCAGE) bloque = new Date(maintenant.getTime() + 100 * 365 * 864e5).toISOString();
        else if (echecs % ECHECS_AVANT_PAUSE === 0) bloque = new Date(maintenant.getTime() + PAUSE_MINUTES * 6e4).toISOString();
        await d.ecrireEssais(tel, { echecs, bloque_jusqua: bloque });
        if (bloque) return non('BLOQUE', { jusqua: bloque, definitif: echecs >= ECHECS_AVANT_BLOCAGE }, 423);
        return non('CODE_FAUX', { restants: ECHECS_AVANT_PAUSE - (echecs % ECHECS_AVANT_PAUSE) }, 401);
      }
      if (essais.echecs) await d.ecrireEssais(tel, { echecs: 0, bloque_jusqua: null });
      const mot = motAleatoire();
      await d.motDePasse(id, mot);
      return ok({ mot });
    }

    /* Personne connectée : crée ou change son code à 4 chiffres (client qui ouvre un spot, ou changement). */
    case 'definir_code': {
      const moi = jeton ? await d.utilisateur(jeton) : null;
      if (!moi) return non('CONNEXION', {}, 401);
      if (!moi.phone225) return non('PAS_DE_NUMERO', {}, 409);
      if (!estCode(corps.code)) return non('DONNEES');
      if (codeTropSimple(corps.code)) return non('CODE_SIMPLE');
      await poserCode(moi.id, corps.code);
      return ok();
    }

    /* Nouveau téléphone ou code oublié : code de récupération donné par l'équipe. */
    case 'recuperer': {
      if (!estNumero(corps.numero)) return non('DONNEES');
      const tel = vers225(corps.numero);
      // Deux preuves possibles : le code reçu sur WhatsApp (`otp`), ou le code donné par l'équipe (`recup`).
      const parWhatsapp = corps.otp !== undefined;
      if (parWhatsapp) {
        if (!(await d.otpActif())) return non('OTP_INACTIF', {}, 409);
        const refus = await controlerOtp(tel, corps.otp);
        if (refus) return refus;
      } else {
        if (typeof corps.recup !== 'string' || !/^\d{6}$/.test(corps.recup)) return non('DONNEES');
        const r = await d.lireRecup(tel);
        if (!r || new Date(r.expire) <= d.maintenant()) return non('RECUP_FAUX', {}, 401);
        if (!pareil(await empreinteRecup(tel, corps.recup), r.empreinte)) {
          if (r.essais + 1 >= RECUP_ESSAIS) await d.effacerRecup(tel);
          else await d.essaiRecup(tel, r.essais + 1);
          return non('RECUP_FAUX', {}, 401);
        }
      }
      const id = await d.compte(tel);
      if (!id) return non(parWhatsapp ? 'OTP_FAUX' : 'RECUP_FAUX', {}, 401);
      // La preuve n'est consommée qu'une fois le compte récupéré : un « code vendeur manquant » ne la brûle pas.
      const consommer = async () => {
        if (parWhatsapp) {
          await d.effacerOtp(tel);
          await d.marquerVerifie(id, tel);
        } else await d.effacerRecup(tel);
      };
      const vendeur = !!(await d.lirePin(id));
      if (vendeur || corps.code !== undefined) {
        if (!estCode(corps.code)) return non('CODE_REQUIS', {}, 409);
        if (codeTropSimple(corps.code)) return non('CODE_SIMPLE');
        await poserCode(id, corps.code);
        const mot = motAleatoire();
        await d.motDePasse(id, mot);
        await consommer();
        await d.ecrireEssais(tel, { echecs: 0, bloque_jusqua: null });
        return ok({ mot });
      }
      if (!estSecret(corps.secret)) return non('DONNEES');
      await d.motDePasse(id, corps.secret);
      await consommer();
      return ok();
    }

    /* Équipe : donne un code de récupération (et débloque le numéro). */
    case 'admin_recuperation': {
      const moi = jeton ? await d.utilisateur(jeton) : null;
      if (!moi) return non('CONNEXION', {}, 401);
      const role = await d.role(moi.id);
      if (role !== 'admin' && role !== 'moderator') return non('ADMIN_REFUSE', {}, 403);
      if (typeof corps.utilisateur !== 'string') return non('DONNEES');
      // Un compte de l'équipe ne peut être récupéré que par un administrateur (pas par un modérateur).
      if (role !== 'admin' && (await d.role(corps.utilisateur))) return non('ADMIN_REFUSE', {}, 403);
      const tel = await d.telephone(corps.utilisateur);
      if (!tel) return non('PAS_DE_NUMERO', {}, 409);
      const code = String(new DataView(d.aleatoire(4).buffer).getUint32(0) % 1_000_000).padStart(6, '0');
      const expire = new Date(d.maintenant().getTime() + RECUP_HEURES * 36e5).toISOString();
      await d.ecrireRecup(tel, { empreinte: await empreinteRecup(tel, code), expire, essais: 0, cree_par: moi.id });
      await d.ecrireEssais(tel, { echecs: 0, bloque_jusqua: null });
      await d.journal(moi.id, 'code_recuperation', corps.utilisateur, 'valable 24 h');
      return ok({ code, expire });
    }
  }
  return non('ACTION', {}, 404);
}
