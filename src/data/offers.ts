/** Offres du jour : une offre limitée dans le temps, publiée par un vendeur dont le spot est en ligne. */
import { formatPrice } from './logic';

export type Offer = {
  spotId: string;
  title: string;
  details: string;
  /** Prix barré : `oldPrice` → `price`. Sans prix barré : seulement la réduction en francs. */
  price: number | null;
  oldPrice: number | null;
  /** Réduction en francs (toujours renseignée). */
  discount: number;
  endsAt: number;
};

export const MAX_TITLE = 60;
export const MAX_DETAILS = 200;
/** Réduction minimale : en dessous, ce n'est pas une offre qu'on peut se représenter. */
export const MIN_DISCOUNT = 50;
/** Montants proposés d'un geste. */
export const QUICK_DISCOUNTS = [500, 1000, 2000] as const;
/** Durées proposées, en heures (le serveur n'en accepte pas d'autres). */
export const DURATIONS = [3, 6, 12, 24] as const;
export type Duration = (typeof DURATIONS)[number];
export const durationLabel = (h: Duration) => (h === 24 ? '24 h' : `${h} h`);

const amount = (v: unknown) => (v == null ? null : Number(v));
const money = (n: number | null) => n !== null && Number.isFinite(n);

/** Lecture prudente d'une ligne du serveur : une ligne abîmée est ignorée. */
export function parseOffer(row: any): Offer | null {
  const endsAt = Date.parse(row?.ends_at);
  const price = amount(row?.price);
  const oldPrice = amount(row?.old_price);
  const discount = amount(row?.discount) ?? 0;
  if (typeof row?.spot_id !== 'string' || !row.spot_id || typeof row?.title !== 'string' || !row.title || !Number.isFinite(endsAt)) return null;
  if ((price !== null && !money(price)) || (oldPrice !== null && !money(oldPrice)) || !Number.isFinite(discount)) return null;
  return { spotId: row.spot_id, title: row.title, details: typeof row.details === 'string' ? row.details : '', price, oldPrice, discount, endsAt };
}

export type OfferInput = { title: string; details: string; mode: 'reduction' | 'prix'; discount: string; oldPrice: string; price: string };

const whole = (t: string) => /^\d{1,6}$/.test(t.trim());

/** Ce qui empêche de publier, ou `null`. */
export function offerError(i: OfferInput): string | null {
  const t = i.title.trim();
  if (t.length < 3) return 'Dis en quelques mots ce qui est en promotion (3 lettres au moins).';
  if (t.length > MAX_TITLE) return `Le nom est trop long (${MAX_TITLE} caractères au plus).`;
  if (i.details.trim().length > MAX_DETAILS) return `Le détail est trop long (${MAX_DETAILS} caractères au plus).`;
  if (i.mode === 'reduction') {
    if (!whole(i.discount)) return 'Entre la réduction en francs (500, 1 000, 2 000…).';
    if (Number(i.discount) < MIN_DISCOUNT) return `La réduction doit être d’au moins ${MIN_DISCOUNT} francs.`;
    return null;
  }
  if (!whole(i.oldPrice) || !whole(i.price)) return 'Entre l’ancien prix et le nouveau prix, en francs.';
  if (Number(i.price) < 1) return 'Le nouveau prix doit être d’au moins 1 franc.';
  if (Number(i.price) >= Number(i.oldPrice)) return 'Le nouveau prix doit être plus bas que l’ancien.';
  return null;
}

/** Les montants à envoyer au serveur. */
export const offerAmounts = (i: OfferInput) =>
  i.mode === 'reduction' ? { oldPrice: null, price: null, discount: Number(i.discount) } : { oldPrice: Number(i.oldPrice), price: Number(i.price), discount: null };

/** « -1 000 F » */
export const discountLabel = (o: Offer) => `-${formatPrice(o.discount)} F`;
/** « 5 000 F → 4 000 F », ou rien sans prix barré. */
export const priceChange = (o: Offer) => (o.oldPrice !== null && o.price !== null ? `${formatPrice(o.oldPrice)} F → ${formatPrice(o.price)} F` : null);
/** Une phrase : « Menu du soir : 5 000 F → 4 000 F » ou « Braisé : -1 000 F ». */
export const offerSentence = (o: Offer) => `${o.title} : ${priceChange(o) ?? discountLabel(o)}`;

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
