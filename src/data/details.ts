/** Données FICTIVES de la fiche complète (avis et menu repris des maquettes). */
import { MENUS } from './menus';
import type { Spot } from './spots';

/** Les quatre rubriques du menu. Une ligne sans rubrique est un plat (anciens menus). */
export const MENU_KINDS = ['plat', 'accompagnement', 'boisson', 'dessert'] as const;
export type MenuKind = (typeof MENU_KINDS)[number];
/** `note` : précision courte (« servi avec alloco ou frites », « 33 cl »). */
export type MenuItem = { name: string; price: number; kind?: MenuKind; note?: string };
export const MAX_NOTE = 80;
export const kindOf = (item: MenuItem): MenuKind => item.kind ?? 'plat';

/** Textes de chaque rubrique, et quelques idées pour aller vite (boissons et accompagnements d'Abidjan). */
export const MENU_SECTIONS: Record<MenuKind, { title: string; add: string; nameLabel: string; noteLabel: string; notePlaceholder: string; namePlaceholder: string; suggestions: string[]; sheet: [string, string] }> = {
  plat: {
    title: 'Plats', add: 'Ajouter un plat', nameLabel: 'Nom du plat', namePlaceholder: 'Porc braisé, demi-portion',
    noteLabel: 'Servi avec (facultatif)', notePlaceholder: 'Alloco, frites ou igname', suggestions: [], sheet: ['Nouveau plat', 'Modifier le plat'],
  },
  accompagnement: {
    title: 'Accompagnements', add: 'Ajouter un accompagnement', nameLabel: 'Nom de l’accompagnement', namePlaceholder: 'Alloco',
    noteLabel: 'Précision (facultatif)', notePlaceholder: 'Portion, en supplément…',
    suggestions: ['Alloco', 'Frites', 'Igname', 'Attiéké', 'Riz', 'Banane plantain', 'Salade'], sheet: ['Nouvel accompagnement', 'Modifier l’accompagnement'],
  },
  boisson: {
    title: 'Boissons', add: 'Ajouter une boisson', nameLabel: 'Nom de la boisson', namePlaceholder: 'Coca-Cola',
    noteLabel: 'Format (facultatif)', notePlaceholder: '33 cl, bouteille 65 cl…',
    suggestions: ['Coca-Cola', 'Fanta', 'Sprite', 'Vody', 'Eau minérale', 'Jus de bissap', 'Beaufort', 'Flag', 'Bock', 'Desperados', 'Heineken'], sheet: ['Nouvelle boisson', 'Modifier la boisson'],
  },
  dessert: {
    title: 'Desserts', add: 'Ajouter un dessert', nameLabel: 'Nom du dessert', namePlaceholder: 'Salade de fruits',
    noteLabel: 'Précision (facultatif)', notePlaceholder: 'Nature, au miel…', suggestions: ['Salade de fruits', 'Glace', 'Gâteau', 'Beignets'], sheet: ['Nouveau dessert', 'Modifier le dessert'],
  },
};

/** Relit un menu venu du serveur : une ligne abîmée est écartée, une rubrique ou une précision inconnue est ignorée. */
export function parseMenuItems(x: unknown): MenuItem[] {
  if (!Array.isArray(x)) return [];
  return x.flatMap((d): MenuItem[] => {
    if (typeof d?.name !== 'string' || !Number.isFinite(d?.price)) return [];
    const kind = MENU_KINDS.find((k) => k === d.kind);
    const note = typeof d.note === 'string' ? d.note.trim().slice(0, MAX_NOTE) : '';
    return [{ name: d.name, price: d.price, ...(kind && kind !== 'plat' ? { kind } : {}), ...(note ? { note } : {}) }];
  });
}

/** La précision d'un plat du menu, retrouvée par son nom (pour le plat phare). */
export const noteOf = (spot: Spot, name: string) => menuOf(spot).find((m) => m.name === name && kindOf(m) === 'plat')?.note;

/** Prix moyen d'un plat, arrondi à 50 F : la moyenne des plats du menu (les boissons et accompagnements n'y comptent pas), ou à défaut de la fiche rapide. */
export function averagePlatPrice(spot: Spot): number | null {
  const all = menuOf(spot);
  const plats = all.filter((m) => kindOf(m) === 'plat');
  const base = plats.length ? plats : spot.dishes;
  if (base.length === 0) return null;
  return Math.round(base.reduce((sum, m) => sum + m.price, 0) / base.length / 50) * 50;
}

/** Les rubriques non vides, dans l'ordre du menu. */
export const menuSections = (menu: MenuItem[]) =>
  MENU_KINDS.map((kind) => ({ kind, title: MENU_SECTIONS[kind].title, items: menu.filter((m) => kindOf(m) === kind) })).filter((s) => s.items.length > 0);
export type Review = {
  id: string;
  /** Identifiant du compte, ou `demo:…` pour un avis d'exemple. */
  authorId: string;
  /** Avis fictif repris des maquettes. */
  example?: boolean;
  author: string;
  commune: string;
  daysAgo: number;
  stars: 1 | 2 | 3 | 4 | 5;
  text: string;
  useful: number;
  photo?: boolean;
  reply?: string;
};

/** La première est la vidéo principale ; les vrais médias viendront de R2. */
export const MEDIA_COUNT = 6;

const REVIEWS: Record<string, Review[]> = {
  'tantie-awa': [
    { id: 'aya', authorId: 'demo:aya', example: true, author: 'Aya K.', commune: 'Cocody', daysAgo: 2, stars: 5, useful: 12, text: "Le porc braisé est tendre et bien assaisonné, l'alloco arrive croustillant. Compte 20 minutes d'attente le samedi soir." },
    { id: 'moussa', authorId: 'demo:moussa', example: true, author: 'Moussa T.', commune: 'Marcory', daysAgo: 5, stars: 3, useful: 2, text: 'Portion petite pour le prix et service lent.' },
    { id: 'yao', authorId: 'demo:yao', example: true, author: 'Yao S.', commune: 'Yopougon', daysAgo: 7, stars: 5, useful: 4, photo: true, text: 'Très bon kédjenou, ambiance sympa.', reply: 'Merci Yao, à très vite pour un autre kédjenou !' },
  ],
};

export const menuOf = (spot: Spot): MenuItem[] => spot.menu ?? MENUS[spot.id] ?? spot.dishes;
export const reviewsOf = (spot: Spot): Review[] => (spot.isTest === false ? [] : (REVIEWS[spot.id] ?? []));

/** Répartition en % des notes, de 5 à 1 étoile. Pour les spots de test, elle est déduite de la moyenne. */
export function ratingShares(spot: Spot): [number, number, number, number, number] {
  if (spot.reviews === 0) return [0, 0, 0, 0, 0];
  if (spot.id === 'tantie-awa') return [82, 12, 4, 1, 1];
  const shares: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  const low = Math.floor(spot.rating);
  const high = Math.min(5, low + 1);
  const upper = Math.round((spot.rating - low) * 100);
  shares[5 - high] += upper;
  shares[5 - low] += 100 - upper;
  return shares;
}

/**
 * Vraie répartition d'un vrai spot, ou `null` si tous ses avis ne sont pas chargés
 * (auteurs bloqués, plus de 100 avis, réseau) : on n'invente jamais de répartition.
 */
export function countedShares(stars: number[], total: number): [number, number, number, number, number] | null {
  if (!total || stars.length !== total) return null;
  return [5, 4, 3, 2, 1].map((n) => Math.round((stars.filter((s) => s === n).length / total) * 100)) as [number, number, number, number, number];
}

export const REVIEW_FILTERS = ['Tous', 'Avec photo', 'Récents', '5 étoiles'] as const;
export type ReviewFilter = (typeof REVIEW_FILTERS)[number];

export function filterReviews(reviews: Review[], filter: ReviewFilter) {
  if (filter === 'Avec photo') return reviews.filter((r) => r.photo);
  if (filter === '5 étoiles') return reviews.filter((r) => r.stars === 5);
  if (filter === 'Récents') return [...reviews].sort((a, b) => a.daysAgo - b.daysAgo);
  // Les vrais avis d'abord, du plus récent au plus ancien ; puis les exemples, du plus utile au moins utile.
  return [...reviews].sort((a, b) => Number(!!a.example) - Number(!!b.example) || (a.example ? b.useful - a.useful : a.daysAgo - b.daysAgo));
}

export const ago = (days: number) => (days === 0 ? "aujourd'hui" : days === 1 ? 'hier' : days < 7 ? `il y a ${days} jours` : days < 14 ? 'il y a 1 semaine' : `il y a ${Math.floor(days / 7)} semaines`);

const DAY_NAMES = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const hour = (h: number) => (h % 24 === 0 ? 'minuit' : `${h % 24} h`);

/** Semaine du lundi au dimanche ; le jour courant est celui d'Abidjan (UTC). */
export function weekHours(spot: Spot, now: Date) {
  const shut = !!spot.closedUntil && now.toISOString().slice(0, 10) <= spot.closedUntil;
  return [1, 2, 3, 4, 5, 6, 0].map((day) => {
    const h = spot.hours[day];
    const today = now.getUTCDay() === day;
    if (today && shut) return { day: DAY_NAMES[day], label: 'Fermé exceptionnellement', closed: true, today };
    return { day: DAY_NAMES[day], label: h ? `${hour(h.open)} – ${hour(h.close)}` : 'Fermé', closed: !h, today };
  });
}
