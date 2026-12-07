/** Offres du jour : une offre limitée dans le temps, publiée par un vendeur dont le spot est en ligne. */
import { formatPrice } from './logic';

export type Offer = { spotId: string; title: string; details: string; price: number | null; endsAt: number };

export const MAX_TITLE = 60;
export const MAX_DETAILS = 200;
/** Durées proposées, en heures (le serveur n'en accepte pas d'autres). */
export const DURATIONS = [3, 6, 12, 24] as const;
export type Duration = (typeof DURATIONS)[number];
export const durationLabel = (h: Duration) => (h === 24 ? '24 h' : `${h} h`);

/** Lecture prudente d'une ligne du serveur : une ligne abîmée est ignorée. */
export function parseOffer(row: any): Offer | null {
  const endsAt = Date.parse(row?.ends_at);
  const price = row?.price == null ? null : Number(row.price);
  if (typeof row?.spot_id !== 'string' || !row.spot_id || typeof row?.title !== 'string' || !row.title || !Number.isFinite(endsAt)) return null;
  if (price !== null && !Number.isFinite(price)) return null;
  return { spotId: row.spot_id, title: row.title, details: typeof row.details === 'string' ? row.details : '', price, endsAt };
}

/** Ce qui empêche de publier, ou `null`. */
export function offerError(title: string, details: string, price: string): string | null {
  const t = title.trim();
  if (t.length < 3) return 'Écris ton offre en quelques mots (3 lettres au moins).';
  if (t.length > MAX_TITLE) return `L’offre est trop longue (${MAX_TITLE} caractères au plus).`;
  if (details.trim().length > MAX_DETAILS) return `Le détail est trop long (${MAX_DETAILS} caractères au plus).`;
  if (price.trim() && !/^\d{1,6}$/.test(price.trim())) return 'Le prix doit être un nombre en francs, sans espace ni virgule.';
  if (price.trim() && Number(price) < 1) return 'Le prix doit être d’au moins 1 franc, ou laisse vide.';
  return null;
}

/** « Encore 3 h », « Encore 25 min », ou `null` une fois finie. */
export function timeLeft(endsAt: number, now: number): string | null {
  const ms = endsAt - now;
  if (ms <= 0) return null;
  const minutes = Math.ceil(ms / 60000);
  if (minutes < 60) return `Encore ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours >= 10 || !rest ? `Encore ${hours} h` : `Encore ${hours} h ${String(rest).padStart(2, '0')}`;
}

export const offerPrice = (o: Offer) => (o.price === null ? null : `${formatPrice(o.price)} F`);
