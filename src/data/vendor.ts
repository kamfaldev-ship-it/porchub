/** Inscription d'un spot par son vendeur. Le serveur revérifie tout (migration vendeurs). */
import { kindOf, parseMenuItems, type MenuItem, type MenuKind } from './details';
import { isValidPhone, phoneDigits } from './me';
import type { LatLng } from './logic';
import type { DayHours, SpotType } from './spots';

export const VENDOR_TYPES = [
  { type: 'four', label: 'Restaurant' },
  { type: 'grill', label: 'Rôtisserie & grill' },
  { type: 'lounge', label: 'Lounge & bar-grill' },
  { type: 'boucher', label: 'Boucherie-charcuterie' },
  { type: 'traiteur', label: 'Traiteur & événements' },
] as const;
export type VendorType = Extract<SpotType, (typeof VENDOR_TYPES)[number]['type']>;

export type SpotDraft = {
  name: string;
  type: VendorType | null;
  commune: string;
  address: string;
  landmark: string;
  /** Numéro montré aux clients (10 chiffres), ou vide. */
  phone: string;
  /** Index 0 = dimanche. */
  hours: DayHours[];
  dineIn: boolean;
  takeaway: boolean;
  delivery: boolean;
  /** Prix saisis, en chiffres seulement. */
  priceMin: string;
  priceMax: string;
  /** Plat principal : obligatoire à l'inscription, c'est le plat phare de la fiche. */
  dishName: string;
  dishPrice: string;
  /**
   * Le reste du menu, facultatif : autres plats, accompagnements, boissons, desserts.
   * `null` : pas relu du serveur (le menu en place n'est alors pas touché à l'envoi).
   */
  menu: MenuItem[] | null;
  position: LatLng | null;
};

export type MySpot = { id: string; draft: SpotDraft; published: boolean; refusal: string };

/** Un des spots du compte (un restaurateur peut en gérer plusieurs). `active` : celui que la gestion affiche. */
export type SpotSummary = { id: string; name: string; commune: string; published: boolean; refusal: string; active: boolean };
/** Même limite que le serveur. */
export const MAX_SPOTS = 5;

export function parseSpotSummary(raw: any): SpotSummary | null {
  if (typeof raw?.id !== 'string' || !raw.id) return null;
  return { id: raw.id, name: text(raw.name), commune: text(raw.commune), published: raw.published === true, refusal: text(raw.refusal), active: raw.active === true };
}

/** « En ligne », « En vérification » ou « À corriger ». */
export const spotStatus = (s: Pick<SpotSummary, 'published' | 'refusal'>) => (s.published ? 'En ligne' : s.refusal ? 'À corriger' : 'En vérification');

export const MAX = { name: 60, address: 120, landmark: 120, dish: 40, price: 200000 };
export const MIN_PRICE = 100;
/** Le menu a 60 lignes au plus (comme le serveur), dont le plat principal. */
export const MAX_MENU_EXTRAS = 59;
/** Rubriques de l'étape « le reste du menu », dans l'ordre où on les propose. */
export const EXTRA_KINDS: readonly MenuKind[] = ['accompagnement', 'boisson', 'plat', 'dessert'];

const weekday: DayHours = { open: 11, close: 23 };
const weekend: DayHours = { open: 11, close: 25 };

export const EMPTY_DRAFT: SpotDraft = {
  name: '', type: null, commune: '', address: '', landmark: '', phone: '',
  // Comme sur la maquette : dimanche fermé, vendredi et samedi jusqu'à 1 h.
  hours: [null, weekday, weekday, weekday, weekday, weekend, weekend],
  dineIn: true, takeaway: false, delivery: false,
  priceMin: '', priceMax: '', dishName: '', dishPrice: '', menu: [], position: null,
};

/** Lundi d'abord, comme à l'écran. */
export const WEEK = [1, 2, 3, 4, 5, 6, 0] as const;
export const DAY_LABELS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

/** Heures du cadran (0 à 23). Une fermeture avant (ou à) l'ouverture tombe le lendemain. */
export const dayHours = (open: number, close: number): DayHours => {
  const o = ((open % 24) + 24) % 24;
  const c = ((close % 24) + 24) % 24;
  return { open: o, close: c <= o ? c + 24 : c };
};

const clock = (h: number) => (h % 24 === 0 ? 'minuit' : `${h % 24} h`);
export const hoursLabel = (d: DayHours) => (!d ? 'Fermé' : d.close - d.open === 24 ? '24 h sur 24' : `${clock(d.open)} – ${clock(d.close)}`);

export const setDay = <T extends { hours: DayHours[] }>(draft: T, day: number, value: DayHours): T => ({ ...draft, hours: draft.hours.map((h, i) => (i === day ? value : h)) });
export const copyMonday = <T extends { hours: DayHours[] }>(draft: T): T => ({ ...draft, hours: draft.hours.map(() => draft.hours[1]) });

export const digits = (t: string) => t.replace(/\D/g, '').replace(/^0+/, '').slice(0, 6);

export const PRICE_PRESETS = [
  { label: 'Moins de 2 000 F', min: 500, max: 2000 },
  { label: '2 000 – 5 000 F', min: 2000, max: 5000 },
  { label: 'Plus de 5 000 F', min: 5000, max: 10000 },
] as const;

export const STEPS = ['spot', 'menu', 'horaires', 'service', 'prix', 'position'] as const;
export type Step = (typeof STEPS)[number];

/** Zone couverte : le grand Abidjan (mêmes limites que le serveur). */
export const inAbidjan = (p: LatLng) => p.latitude >= 5.15 && p.latitude <= 5.55 && p.longitude >= -4.25 && p.longitude <= -3.75;

const validPrice = (t: string) => /^\d{1,6}$/.test(t) && Number(t) >= MIN_PRICE && Number(t) <= MAX.price;

/** Ce qui empêche de passer à l'étape suivante, ou `null`. */
export function stepError(draft: SpotDraft, step: Step): string | null {
  if (step === 'spot') {
    if (draft.name.trim().length < 2) return 'Écris le nom de ton spot.';
    if (!draft.commune) return 'Choisis ta commune.';
    if (draft.address.trim().length < 3) return 'Écris l’adresse : rue ou quartier.';
    if (draft.phone && !isValidPhone(draft.phone)) return 'Le numéro pour les clients doit avoir 10 chiffres et commencer par 0.';
  }
  if (step === 'menu') {
    if (!draft.dishName.trim()) return 'Écris le nom de ton plat principal.';
    if (!validPrice(draft.dishPrice)) return `Écris le prix de ton plat principal, entre ${MIN_PRICE} et 200 000 F.`;
  }
  if (step === 'horaires' && draft.hours.every((h) => !h)) return 'Ouvre au moins un jour.';
  if (step === 'service') {
    if (!draft.type) return 'Choisis le type de ton spot.';
    if (!draft.dineIn && !draft.takeaway && !draft.delivery) return 'Choisis au moins une façon de servir.';
  }
  if (step === 'prix') {
    if (!validPrice(draft.priceMin) || !validPrice(draft.priceMax)) return `Écris deux prix entre ${MIN_PRICE} et 200 000 F.`;
    if (Number(draft.priceMin) > Number(draft.priceMax)) return 'Le premier prix doit être le plus petit.';
  }
  if (step === 'position') {
    if (!draft.position) return 'Déplace la carte pour placer ton spot.';
    if (!inAbidjan(draft.position)) return 'Ton spot doit être dans le grand Abidjan.';
  }
  return null;
}

export const firstInvalidStep = (draft: SpotDraft) => STEPS.find((s) => stepError(draft, s)) ?? null;

/** `adding` : un spot de plus sur le même compte, au lieu de la fiche du spot actif. */
export const toPayload = (d: SpotDraft, adding = false) => ({
  name: d.name.trim(), type: d.type, commune: d.commune, address: d.address.trim(), landmark: d.landmark.trim(),
  phone: d.phone ? `+225${d.phone}` : '',
  hours: d.hours, dine_in: d.dineIn, takeaway: d.takeaway, delivery: d.delivery,
  price_min: Number(d.priceMin), price_max: Number(d.priceMax),
  dish_name: d.dishName.trim(), dish_price: d.dishName.trim() ? Number(d.dishPrice) : null,
  // Le menu complet : le plat principal d'abord, puis le reste. Absent si on ne connaît pas le menu en place.
  ...(d.menu !== null ? { menu: [...(d.dishName.trim() ? [{ name: d.dishName.trim(), price: Number(d.dishPrice) }] : []), ...d.menu] } : {}),
  latitude: d.position?.latitude, longitude: d.position?.longitude,
  ...(adding ? { new: true } : {}),
});

const text = (x: unknown) => (typeof x === 'string' ? x : '');
const flag = (x: unknown, otherwise: boolean) => (typeof x === 'boolean' ? x : otherwise);
const isDay = (x: any): x is DayHours => x === null || (Number.isInteger(x?.open) && Number.isInteger(x?.close) && x.open >= 0 && x.open < 24 && x.close > x.open && x.close <= x.open + 24);

/** Relit un brouillon enregistré en écartant tout ce qui est abîmé. */
export function parseDraft(raw: any): SpotDraft {
  const position = raw?.position;
  return {
    name: text(raw?.name).slice(0, MAX.name),
    type: VENDOR_TYPES.find((t) => t.type === raw?.type)?.type ?? null,
    commune: text(raw?.commune),
    address: text(raw?.address).slice(0, MAX.address),
    landmark: text(raw?.landmark).slice(0, MAX.landmark),
    phone: phoneDigits(text(raw?.phone)),
    hours: Array.isArray(raw?.hours) && raw.hours.length === 7 && raw.hours.every(isDay) ? raw.hours : EMPTY_DRAFT.hours,
    dineIn: flag(raw?.dineIn, true), takeaway: flag(raw?.takeaway, false), delivery: flag(raw?.delivery, false),
    priceMin: digits(text(raw?.priceMin)), priceMax: digits(text(raw?.priceMax)),
    dishName: text(raw?.dishName).slice(0, MAX.dish), dishPrice: digits(text(raw?.dishPrice)),
    menu: raw?.menu === null ? null : parseMenuItems(raw?.menu).filter((m) => m.name.trim()).slice(0, MAX_MENU_EXTRAS),
    position: Number.isFinite(position?.latitude) && Number.isFinite(position?.longitude) ? { latitude: position.latitude, longitude: position.longitude } : null,
  };
}

/** Le menu enregistré sans son plat principal (première ligne envoyée à l'inscription). */
export function menuExtras(menu: MenuItem[], dish: { name: string; price: number } | undefined): MenuItem[] {
  const main = dish ? menu.findIndex((m) => kindOf(m) === 'plat' && m.name === dish.name && m.price === dish.price) : -1;
  return main < 0 ? menu : menu.filter((_, i) => i !== main);
}

/** Réponse de `my_spot()`, avec `menu` ajouté par `my_spot_menu()` (absent : menu inconnu). */
export function parseMySpot(row: any): MySpot | null {
  if (!text(row?.id) || !text(row?.name)) return null;
  const dish = Array.isArray(row.dishes) ? row.dishes[0] : undefined;
  const menu = 'menu' in row ? menuExtras(parseMenuItems(row.menu), dish) : null;
  return {
    id: row.id,
    published: row.published === true,
    refusal: text(row.refusal),
    draft: parseDraft({
      name: row.name, type: row.type, commune: row.commune, address: row.address, landmark: row.landmark,
      phone: text(row.phone).replace(/^\+225/, ''), hours: row.hours, dineIn: row.dine_in, takeaway: row.takeaway, delivery: row.delivery,
      priceMin: String(row.price_min ?? ''), priceMax: String(row.price_max ?? ''),
      dishName: text(dish?.name), dishPrice: dish ? String(dish.price) : '',
      menu,
      position: { latitude: row.latitude, longitude: row.longitude },
    }),
  };
}
