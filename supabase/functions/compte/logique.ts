/**
 * Logique de la fonction « compte » (connexion par numéro, sans code envoyé), sans dépendance à Deno :
 * testée par Jest (__tests__/compte-fonction.test.ts), branchée sur Supabase dans index.ts.
 *
 * Clients : le compte est tenu par un secret aléatoire gardé sur le téléphone (mot de passe Supabase).
 * Vendeurs et équipe : code à 4 chiffres. Seule son empreinte est gardée ; à chaque connexion réussie, le mot de
 * passe Supabase du compte est remplacé par un mot aléatoire rendu au téléphone, qui se connecte avec. Le code à
 * 4 chiffres ne sert donc jamais de mot de passe : il ne peut être essayé qu'ici, avec blocage.
 */

export type Essais = { echecs: number; bloque_jusqua: string | null };
export type Recup = { empreinte: string; expire: string; essais: number };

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
};

export type Reponse = { status: number; body: Record<string, unknown> };
const ok = (body: Record<string, unknown> = {}): Reponse => ({ status: 200, body: { ok: true, ...body } });
const non = (erreur: string, extra: Record<string, unknown> = {}, status = 400): Reponse => ({ status, body: { ok: false, erreur, ...extra } });

export const ECHECS_AVANT_PAUSE = 5;
export const ECHECS_AVANT_BLOCAGE = 10;
export const PAUSE_MINUTES = 15;
export const RECUP_HEURES = 24;
export const RECUP_ESSAIS = 5;

const estNumero = (t: unknown): t is string => typeof t === 'string' && /^0\d{9}$/.test(t);
const estCode = (t: unknown): t is string => typeof t === 'string' && /^\d{4}$/.test(t);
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

/** Comparaison à temps constant. */
const pareil = (a: string, b: string) => a.length === b.length && [...a].reduce((acc, c, i) => acc | (c.charCodeAt(0) ^ b.charCodeAt(i)), 0) === 0;

export async function traiter(action: string, corps: Record<string, unknown>, jeton: string | null, d: Deps): Promise<Reponse> {
  const motAleatoire = () => b64url(d.aleatoire(32));

  const poserCode = async (id: string, code: string) => {
    const sel = hex(d.aleatoire(16));
    await d.ecrirePin(id, await empreinte(code, sel, d.poivre), sel);
  };

  switch (action) {
    /* Client : prénom + numéro (saisi deux fois dans l'app) + secret du téléphone. */
    case 'client_creer': {
      const prenom = prenomPropre(corps.prenom);
      if (!estNumero(corps.numero) || !prenom || !estSecret(corps.secret)) return non('DONNEES');
      const tel = vers225(corps.numero);
      const id = await d.compte(tel);
      if (id) return non('NUMERO_PRIS', { vendeur: !!(await d.lirePin(id)) }, 409);
      await d.creer(tel, corps.secret, prenom);
      return ok();
    }

    /* Vendeur : prénom + numéro + code à 4 chiffres. */
    case 'vendeur_creer': {
      const prenom = prenomPropre(corps.prenom);
      if (!estNumero(corps.numero) || !prenom || !estCode(corps.code)) return non('DONNEES');
      if (codeTropSimple(corps.code)) return non('CODE_SIMPLE');
      const tel = vers225(corps.numero);
      if (await d.compte(tel)) return non('NUMERO_PRIS', {}, 409);
      const mot = motAleatoire();
      const id = await d.creer(tel, mot, prenom);
      await poserCode(id, corps.code);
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
      if (!estNumero(corps.numero) || typeof corps.recup !== 'string' || !/^\d{6}$/.test(corps.recup)) return non('DONNEES');
      const tel = vers225(corps.numero);
      const r = await d.lireRecup(tel);
      if (!r || new Date(r.expire) <= d.maintenant()) return non('RECUP_FAUX', {}, 401);
      if (!pareil(await empreinteRecup(tel, corps.recup), r.empreinte)) {
        if (r.essais + 1 >= RECUP_ESSAIS) await d.effacerRecup(tel);
        else await d.essaiRecup(tel, r.essais + 1);
        return non('RECUP_FAUX', {}, 401);
      }
      const id = await d.compte(tel);
      if (!id) return non('RECUP_FAUX', {}, 401);
      const vendeur = !!(await d.lirePin(id));
      if (vendeur || corps.code !== undefined) {
        if (!estCode(corps.code)) return non('CODE_REQUIS', {}, 409);
        if (codeTropSimple(corps.code)) return non('CODE_SIMPLE');
        await poserCode(id, corps.code);
        const mot = motAleatoire();
        await d.motDePasse(id, mot);
        await d.effacerRecup(tel);
        await d.ecrireEssais(tel, { echecs: 0, bloque_jusqua: null });
        return ok({ mot });
      }
      if (!estSecret(corps.secret)) return non('DONNEES');
      await d.motDePasse(id, corps.secret);
      await d.effacerRecup(tel);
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
