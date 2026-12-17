/** Espace du vendeur dont le spot est en ligne : lecture et calculs. */
import { ago, kindOf, MAX_NOTE, MenuItem, MenuKind, parseMenuItems } from './details';
import { formatHour, openStatus } from './logic';
import type { DayHours, Spot } from './spots';
import { MAX, MIN_PRICE, parseDraft, VendorType } from './vendor';

export type Identity = { name: string; commune: string; address: string; landmark: string };

export type ManagedSpot = Identity & {
  id: string;
  type: VendorType | null;
  /** 10 chiffres, ou vide. */
  phone: string;
  hours: DayHours[];
  priceMin: number;
  priceMax: number;
  menu: MenuItem[];
  /** Position du plat phare dans le menu. */
  star: number;
  published: boolean;
  /** Dernier jour de fermeture (AAAA-MM-JJ), ou `null`. */
  closedUntil: string | null;
  /** Nouveau nom, commune ou adresse en attente de vérification. */
  pendingIdentity: Identity | null;
  publishedAt: number | null;
};

export type VendorReview = {
  id: string;
  author: string;
  commune: string;
  stars: number;
  text: string;
  createdAt: number;
  updatedAt: number;
  reply: string;
};

export const EVENT_KINDS = ['view', 'call', 'route', 'favorite'] as const;
export type EventKind = (typeof EVENT_KINDS)[number];
export type Stat = { day: string; kind: EventKind; n: number };

export type VendorSpace = { spot: ManagedSpot; reviews: VendorReview[]; stats: Stat[] };

export const MAX_REPLY = 500;
export const MAX_MENU = 60;
export const MAX_ITEM_NAME = 60;
export const MAX_CLOSURE_DAYS = 90;

const text = (x: unknown) => (typeof x === 'string' ? x : '');
const day = (x: unknown) => (typeof x === 'string' && /^\d{4}-\d{2}-\d{2}/.test(x) ? x.slice(0, 10) : null);
const time = (x: unknown) => Date.parse(text(x)) || 0;
const items = parseMenuItems;

/** Réponse de `vendor_space()`. `null` : ce compte n'a pas de spot. */
export function parseSpace(raw: any): VendorSpace | null {
  const s = raw?.spot;
  if (!text(s?.id) || !text(s?.name)) return null;
  const dishes = items(s.dishes);
  const full = items(s.menu);
  const menu = full.length ? full : dishes;
  const star = Math.max(0, menu.findIndex((m) => m.name === dishes[0]?.name && m.price === dishes[0]?.price));
  const draft = parseDraft({ type: s.type, hours: s.hours, phone: text(s.phone).replace(/^\+225/, '') });
  const pending = s.pending_identity;
  return {
    spot: {
      id: s.id, name: s.name, type: draft.type, commune: text(s.commune), address: text(s.address), landmark: text(s.landmark),
      phone: draft.phone, hours: draft.hours,
      priceMin: Number(s.price_min) || 0, priceMax: Number(s.price_max) || 0,
      menu, star, published: s.published === true, closedUntil: day(s.closed_until),
      pendingIdentity: text(pending?.name) ? { name: pending.name, commune: text(pending.commune), address: text(pending.address), landmark: text(pending.landmark) } : null,
      publishedAt: time(s.published_at) || null,
    },
    reviews: (Array.isArray(raw.reviews) ? raw.reviews : [])
      .filter((r: any) => text(r?.id) && Number.isInteger(r?.stars))
      .map((r: any): VendorReview => ({ id: r.id, author: text(r.author) || 'Utilisateur', commune: text(r.commune), stars: r.stars, text: text(r.body), createdAt: time(r.created_at), updatedAt: time(r.updated_at), reply: text(r.reply) })),
    stats: (Array.isArray(raw.stats) ? raw.stats : [])
      .filter((t: any) => day(t?.day) && EVENT_KINDS.includes(t?.kind) && Number.isFinite(t?.n))
      .map((t: any): Stat => ({ day: day(t.day)!, kind: t.kind, n: t.n })),
  };
}

/* ---------- Dates (Abidjan est à l'heure UTC) ---------- */
export const isoDay = (now: Date) => now.toISOString().slice(0, 10);
export const addDays = (iso: string, n: number) => isoDay(new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400000));
export const closedOn = (closedUntil: string | null | undefined, iso: string) => !!closedUntil && iso <= closedUntil;
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const frenchDay = (iso: string) => {
  const [, m, d] = iso.split('-').map(Number);
  return `${d === 1 ? '1er' : d} ${MONTHS[m - 1]}`;
};

export function timeAgo(at: number, now: Date) {
  const minutes = Math.max(0, Math.floor((now.getTime() - at) / 60000));
  if (minutes < 1) return 'à l’instant';
  if (minutes < 60) return `il y a ${minutes} min`;
  if (minutes < 24 * 60) return `il y a ${Math.floor(minutes / 60)} h`;
  return ago(Math.floor(minutes / 1440));
}

/** Ce que voient les clients aujourd'hui, pour la carte « Ouvert / Fermé » de la fiche. */
export function todayStatus(spot: ManagedSpot, now: Date) {
  const today = isoDay(now);
  const forced = closedOn(spot.closedUntil, today);
  const state = openStatus({ hours: spot.hours, closedUntil: spot.closedUntil } as Spot, now);
  if (forced) return { forced, open: false, title: spot.closedUntil === today ? 'Fermé aujourd’hui' : `Fermé jusqu’au ${frenchDay(spot.closedUntil!)}` };
  if (state.open) return { forced, open: true, title: `Ouvert jusqu’à ${formatHour(state.until ?? 0)}` };
  return { forced, open: false, title: spot.hours[now.getUTCDay()] ? 'Fermé à cette heure' : 'Jour de repos' };
}

/* ---------- Statistiques ---------- */
export const PERIODS = [7, 30] as const;
export type Period = (typeof PERIODS)[number];

const total = (stats: Stat[], kind: EventKind, from: string, to: string) => stats.reduce((sum, s) => (s.kind === kind && s.day >= from && s.day <= to ? sum + s.n : sum), 0);

/** Total de la période (aujourd'hui compris) et évolution en % ; `null` quand la période d'avant est vide. */
export function periodTotal(stats: Stat[], kind: EventKind, days: Period, today: string) {
  const current = total(stats, kind, addDays(today, 1 - days), today);
  const previous = total(stats, kind, addDays(today, 1 - 2 * days), addDays(today, -days));
  return { current, change: previous ? Math.round(((current - previous) / previous) * 100) : null };
}

const LETTERS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
export const dailyViews = (stats: Stat[], today: string) =>
  Array.from({ length: 7 }, (_, i) => {
    const iso = addDays(today, i - 6);
    return { day: iso, letter: LETTERS[new Date(`${iso}T00:00:00Z`).getUTCDay()], n: total(stats, 'view', iso, iso) };
  });

export const average = (reviews: VendorReview[]) => (reviews.length ? reviews.reduce((t, r) => t + r.stars, 0) / reviews.length : 0);
export const newThisWeek = (reviews: VendorReview[], now: Date) => reviews.filter((r) => now.getTime() - r.createdAt < 7 * 86400000).length;

export const REVIEW_TABS = ['Tous', 'Sans réponse', '5 étoiles', '3 et moins'] as const;
export type ReviewTab = (typeof REVIEW_TABS)[number];
export const reviewsFor = (reviews: VendorReview[], tab: ReviewTab) =>
  tab === 'Sans réponse' ? reviews.filter((r) => !r.reply) : tab === '5 étoiles' ? reviews.filter((r) => r.stars === 5) : tab === '3 et moins' ? reviews.filter((r) => r.stars <= 3) : reviews;

/* ---------- Notifications (calculées, sans envoi sur le téléphone pour le moment) ---------- */
export type Notice = { id: string; icon: 'msg' | 'check' | 'info'; text: string; at: number; reviewId?: string; videoId?: string };

export function notices({ spot, reviews }: VendorSpace, extra: Notice[] = []): Notice[] {
  const list: Notice[] = reviews.map((r) => ({ id: `avis-${r.id}`, icon: 'msg', text: `Nouvel avis ${r.stars} ${r.stars > 1 ? 'étoiles' : 'étoile'} de ${r.author}`, at: r.createdAt, reviewId: r.id }));
  if (spot.publishedAt) list.push({ id: 'en-ligne', icon: 'check', text: 'Ton spot est en ligne', at: spot.publishedAt });
  return [...list, ...extra].sort((a, b) => b.at - a.at).slice(0, 50);
}
export const unreadCount = (list: Notice[], seenAt: number) => list.filter((n) => n.at > seenAt).length;

/* ---------- Menu ---------- */
/** Les prix sont des textes pendant la saisie. */
export type ItemInput = { name: string; price: string; note?: string };

/** « le plat », « la boisson »… pour les messages. */
const THE: Record<MenuKind, string> = { plat: 'du plat', accompagnement: 'de l’accompagnement', boisson: 'de la boisson', dessert: 'du dessert' };

export function itemError({ name, price, note = '' }: ItemInput, kind: MenuKind = 'plat') {
  if (name.trim().length < 2 || name.trim().length > MAX_ITEM_NAME) return `Écris le nom ${THE[kind]}.`;
  if (note.trim().length > MAX_NOTE) return `La précision est trop longue (${MAX_NOTE} caractères au plus).`;
  const n = Number(price);
  return /^\d{1,6}$/.test(price) && n >= MIN_PRICE && n <= MAX.price ? null : `Écris un prix entre ${MIN_PRICE} et 200 000 F.`;
}

export function rangeError(min: string, max: string) {
  const valid = (t: string) => /^\d{1,6}$/.test(t) && Number(t) >= MIN_PRICE && Number(t) <= MAX.price;
  if (!valid(min) || !valid(max)) return `Écris deux prix entre ${MIN_PRICE} et 200 000 F.`;
  return Number(min) > Number(max) ? 'Le premier prix doit être le plus petit.' : null;
}

/** Retire une ligne en gardant l'étoile sur le même plat ; si c'était lui, elle passe au premier plat. */
export function removeItem(menu: MenuItem[], star: number, index: number) {
  const next = menu.filter((_, i) => i !== index);
  if (index !== star) return { menu: next, star: index < star ? star - 1 : star };
  return { menu: next, star: Math.max(0, next.findIndex((m) => kindOf(m) === 'plat')) };
}
