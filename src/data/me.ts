/**
 * Données personnelles, pour l'instant enregistrées sur le téléphone seulement.
 * Fonctions pures : elles seront remplacées par des appels Supabase.
 */
import { normalize } from './logic';

export const CRITERIA_NAMES = ['Goût', 'Portion', 'Accueil', 'Prix'] as const;
export type CriterionName = (typeof CRITERIA_NAMES)[number];
export const MAX_COMMENT = 500;
export const MAX_LIST_NAME = 30;
export const MAX_NAME = 30;
const MAX_SEEN = 5;

export type FavList = { id: string; name: string; spotIds: string[] };
export type Blocked = { id: string; name: string };
export type MyReview = {
  spotId: string;
  owner: string;
  stars: number;
  /** 0 : critère non noté (il est facultatif). */
  criteria: Record<CriterionName, number>;
  text: string;
  updatedAt: number;
};

export type Me = {
  /** Numéro connecté (10 chiffres), ou `null`. */
  session: string | null;
  names: Record<string, string>;
  reviews: MyReview[];
  lists: FavList[];
  blocked: Blocked[];
  /** Compte avec lequel les favoris sont synchronisés, ou `null` (favoris propres au téléphone). */
  listsOwner: string | null;
  /** Des changements de favoris restent à envoyer au serveur. */
  listsDirty: boolean;
  /** Derniers spots consultés, le plus récent d'abord. */
  seen: string[];
  lite: boolean;
};

export const DEFAULT_LISTS: FavList[] = [
  { id: 'a-tester', name: 'À tester', spotIds: [] },
  { id: 'preferes', name: 'Mes préférés', spotIds: [] },
];
export const isDefaultList = (id: string) => DEFAULT_LISTS.some((l) => l.id === id);

export const EMPTY_ME: Me = { session: null, names: {}, reviews: [], lists: DEFAULT_LISTS, blocked: [], listsOwner: null, listsDirty: false, seen: [], lite: false };

const isText = (x: unknown): x is string => typeof x === 'string';
const texts = (x: unknown) => (Array.isArray(x) ? [...new Set(x.filter(isText))] : []);
const note = (x: unknown) => (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= 5 ? x : 0);

/** Garde les listes lisibles, avec toujours les deux listes de base en tête. */
export function parseLists(raw: unknown): FavList[] {
  const saved: FavList[] = Array.isArray(raw)
    ? raw.filter((l: FavList) => l && isText(l.id) && isText(l.name)).map((l: FavList) => ({ id: l.id, name: l.name, spotIds: texts(l.spotIds) }))
    : [];
  return [...DEFAULT_LISTS.map((d) => saved.find((l) => l.id === d.id) ?? d), ...saved.filter((l) => !isDefaultList(l.id))];
}

const parseBlocked = (raw: unknown): Blocked[] =>
  Array.isArray(raw) ? raw.filter((b: Blocked) => b && isText(b.id) && isText(b.name)).map((b: Blocked) => ({ id: b.id, name: b.name })) : [];

/** Relit les données enregistrées en écartant tout ce qui est abîmé. */
export function parseMe(raw: string | null): Me {
  try {
    const p = JSON.parse(raw ?? 'null');
    if (!p || typeof p !== 'object') return EMPTY_ME;
    return {
      session: isText(p.session) && isAccount(p.session) ? p.session : null,
      names: Object.fromEntries(Object.entries(p.names ?? {}).filter((e): e is [string, string] => isText(e[1]))),
      reviews: (Array.isArray(p.reviews) ? p.reviews : [])
        .filter((r: MyReview) => r && isText(r.spotId) && isText(r.owner) && note(r.stars) > 0)
        .map((r: MyReview) => ({
          spotId: r.spotId,
          owner: r.owner,
          stars: r.stars,
          criteria: Object.fromEntries(CRITERIA_NAMES.map((c) => [c, note(r.criteria?.[c])])) as MyReview['criteria'],
          text: isText(r.text) ? r.text.slice(0, MAX_COMMENT) : '',
          updatedAt: Number.isFinite(r.updatedAt) ? r.updatedAt : 0,
        })),
      lists: parseLists(p.lists),
      blocked: parseBlocked(p.blocked),
      listsOwner: isText(p.listsOwner) ? p.listsOwner : null,
      listsDirty: p.listsDirty === true,
      seen: texts(p.seen).slice(0, MAX_SEEN),
      lite: p.lite === true,
    };
  } catch {
    return EMPTY_ME;
  }
}

/* Numéros ivoiriens : 10 chiffres commençant par 0. */
/** Compte = numéro (vendeurs, 10 chiffres) ou e-mail (clients). */
export const MAX_EMAIL = 254;
export const cleanEmail = (t: string) => t.trim().toLowerCase().slice(0, MAX_EMAIL);
export const isEmail = (t: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t);
export const isAccount = (id: string) => isValidPhone(id) || isEmail(id);
/** Ce qui s'affiche sous le nom : l'e-mail tel quel, ou le numéro au format +225. */
export const accountLabel = (id: string) => (isEmail(id) ? id : fullPhone(id));
export const phoneDigits = (t: string) => t.replace(/\D/g, '').slice(0, 10);
export const isValidPhone = (digits: string) => /^0\d{9}$/.test(digits);
export const formatPhone = (digits: string) => digits.replace(/(\d{2})(?=\d)/g, '$1 ');
/** Pour l'affichage : le numéro ne se coupe pas en fin de ligne. */
export const displayPhone = (digits: string) => formatPhone(digits).replace(/ /g, '\u00a0');
/** Avec l'indicatif, d'un seul tenant. Accepte « 07… » comme « +22507… ». */
export const fullPhone = (phone: string) => `+225\u00a0${displayPhone(phone.replace(/^\+225/, ''))}`;

export const myName = (me: Me) => (me.session ? (me.names[me.session] ?? '') : '');
export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => [...w][0].toUpperCase()).join('');

/* Favoris */
export const isFavorite = (me: Me, spotId: string) => me.lists.some((l) => l.spotIds.includes(spotId));
export const favoriteCount = (me: Me) => new Set(me.lists.flatMap((l) => l.spotIds)).size;

export const toggleFavorite = (me: Me, listId: string, spotId: string): Me => ({
  ...me,
  listsDirty: true,
  lists: me.lists.map((l) =>
    l.id !== listId ? l : { ...l, spotIds: l.spotIds.includes(spotId) ? l.spotIds.filter((x) => x !== spotId) : [spotId, ...l.spotIds] },
  ),
});

export function listNameError(me: Me, name: string): string | null {
  if (!name.trim()) return 'Donne un nom à ta liste.';
  if (me.lists.some((l) => normalize(l.name) === normalize(name))) return 'Tu as déjà une liste avec ce nom.';
  return null;
}

export function createList(me: Me, id: string, name: string, spotIds: string[] = []): Me {
  if (listNameError(me, name)) return me;
  return { ...me, listsDirty: true, lists: [...me.lists, { id, name: name.trim().slice(0, MAX_LIST_NAME), spotIds }] };
}

export const deleteList = (me: Me, id: string): Me => (isDefaultList(id) ? me : { ...me, listsDirty: true, lists: me.lists.filter((l) => l.id !== id) });

/** Réunit deux jeux de listes sans rien perdre. Deux listes de même nom n'en font qu'une. */
export function mergeLists(first: FavList[], second: FavList[]): FavList[] {
  const result = parseLists(first).map((l) => ({ ...l }));
  for (const list of second) {
    const same = result.find((l) => l.id === list.id || normalize(l.name) === normalize(list.name));
    if (same) same.spotIds = [...new Set([...same.spotIds, ...list.spotIds])];
    else result.push(list);
  }
  return result;
}

/**
 * Que faire des favoris à la connexion ? `remote` vaut `null` si le compte n'en a pas encore.
 * - déjà synchronisés avec ce compte : le serveur fait foi, sauf changements pas encore envoyés ;
 * - favoris ajoutés sans compte : on les réunit à ceux du compte ;
 * - restes d'un autre compte : on ne les mélange jamais.
 */
export function syncLists(me: Me, remote: FavList[] | null): Me {
  const phone = me.session;
  if (!phone) return me;
  if (me.listsOwner === phone) {
    if (me.listsDirty || !remote) return me.listsDirty ? me : { ...me, listsDirty: true };
    return { ...me, lists: parseLists(remote) };
  }
  if (me.listsOwner === null) {
    const lists = mergeLists(remote ?? [], me.lists);
    return { ...me, lists, listsOwner: phone, listsDirty: !remote || JSON.stringify(lists) !== JSON.stringify(parseLists(remote)) };
  }
  return { ...me, lists: parseLists(remote), listsOwner: phone, listsDirty: false };
}

/* Avis */
export const myReviews = (me: Me) => me.reviews.filter((r) => r.owner === me.session).sort((a, b) => b.updatedAt - a.updatedAt);
export const myReviewOf = (me: Me, spotId: string) => me.reviews.find((r) => r.owner === me.session && r.spotId === spotId);

/** Un seul avis par personne et par spot : le nouveau remplace l'ancien. */
export function saveReview(me: Me, draft: Omit<MyReview, 'owner' | 'updatedAt'>, now: number): Me {
  if (!me.session || note(draft.stars) === 0) return me;
  const owner = me.session;
  const review: MyReview = { ...draft, text: draft.text.trim().slice(0, MAX_COMMENT), owner, updatedAt: now };
  return { ...me, reviews: [review, ...me.reviews.filter((r) => !(r.owner === owner && r.spotId === draft.spotId))] };
}

/** Remplace les avis du compte par ceux du serveur. */
export const setMyReviews = (me: Me, owner: string, reviews: MyReview[]): Me => ({ ...me, reviews: [...reviews, ...me.reviews.filter((r) => r.owner !== owner)] });

export const deleteReview = (me: Me, spotId: string): Me => ({ ...me, reviews: me.reviews.filter((r) => !(r.owner === me.session && r.spotId === spotId)) });

/* Compte */
export const signIn = (me: Me, account: string): Me => (isAccount(account) ? { ...me, session: account } : me);
/**
 * Les favoris et blocages enregistrés en ligne quittent le téléphone avec le compte :
 * la personne suivante ne doit pas les voir. Ceux pas encore envoyés restent.
 */
export const signOut = (me: Me): Me =>
  me.session && me.listsOwner === me.session && !me.listsDirty
    ? { ...me, session: null, lists: DEFAULT_LISTS, listsOwner: null, blocked: [] }
    : { ...me, session: null };
export const rename = (me: Me, name: string): Me => (me.session ? { ...me, names: { ...me.names, [me.session]: name.trim().slice(0, MAX_NAME) } } : me);

/** Suppression du compte : plus aucune donnée personnelle ne reste. */
export function deleteAccount(me: Me): Me {
  if (!me.session) return me;
  const names = { ...me.names };
  delete names[me.session];
  return { ...EMPTY_ME, names, reviews: me.reviews.filter((r) => r.owner !== me.session), lite: me.lite };
}

/* Divers */
export const isBlocked = (me: Me, authorId: string) => me.blocked.some((b) => b.id === authorId);
export const block = (me: Me, who: Blocked): Me => (isBlocked(me, who.id) ? me : { ...me, blocked: [...me.blocked, who] });
export const unblock = (me: Me, id: string): Me => ({ ...me, blocked: me.blocked.filter((b) => b.id !== id) });
export const markSeen = (me: Me, spotId: string): Me =>
  me.seen[0] === spotId ? me : { ...me, seen: [spotId, ...me.seen.filter((x) => x !== spotId)].slice(0, MAX_SEEN) };
