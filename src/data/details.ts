/** Données FICTIVES de la fiche complète (avis et menu repris des maquettes). */
import { MENUS } from './menus';
import type { Spot } from './spots';

export type MenuItem = { name: string; price: number };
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
