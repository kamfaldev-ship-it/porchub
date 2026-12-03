import type { Equipment, Spot, SpotType } from './spots';

export type LatLng = { latitude: number; longitude: number };
export type Region = LatLng & { latitudeDelta: number; longitudeDelta: number };

/** Abidjan est à UTC+0 : on lit l'heure UTC, quel que soit le réglage du téléphone. */
export function openStatus(spot: Spot, now: Date): { open: boolean; until: number | null } {
  const day = now.getUTCDay();
  const hour = now.getUTCHours() + now.getUTCMinutes() / 60;
  // Le vendeur a coupé « Ouvert » : même la fin de soirée de la veille est fermée.
  if (spot.closedUntil && now.toISOString().slice(0, 10) <= spot.closedUntil) return { open: false, until: null };
  // La soirée d'un jour fermé ne continue pas après minuit.
  const eveOpen = !spot.closedUntil || new Date(now.getTime() - 86400000).toISOString().slice(0, 10) > spot.closedUntil;
  const yesterday = eveOpen ? spot.hours[(day + 6) % 7] : null;
  if (yesterday && hour + 24 < yesterday.close) return { open: true, until: yesterday.close - 24 };
  const today = spot.hours[day];
  if (today && hour >= today.open && hour < today.close) return { open: true, until: today.close % 24 };
  return { open: false, until: null };
}

export const formatHour = (h: number) => (h === 0 ? 'minuit' : `${h} h`);

export function distanceMeters(a: LatLng, b: LatLng) {
  const rad = Math.PI / 180;
  const x = (b.longitude - a.longitude) * rad * Math.cos(((a.latitude + b.latitude) / 2) * rad);
  const y = (b.latitude - a.latitude) * rad;
  return Math.hypot(x, y) * 6371000;
}

export function formatDistance(m: number) {
  const rounded = Math.round(m / 10) * 10;
  return rounded < 1000 ? `${rounded} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`;
}

export const formatPrice = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
export const formatRating = (n: number) => n.toFixed(1).replace('.', ',');

export const DISTANCES = [500, 1000, 1500, 2000, 3000, 5000] as const;
export const BUDGETS = [
  { label: 'Moins de 2 000 F', min: 0, max: 1999 },
  { label: '2 000 – 5 000 F', min: 2000, max: 5000 },
  { label: 'Plus de 5 000 F', min: 5001, max: Infinity },
] as const;
export type Budget = (typeof BUDGETS)[number]['label'];
export const RATINGS = [{ label: 'Toutes', value: 0 }, { label: '3 +', value: 3 }, { label: '4 +', value: 4 }, { label: '4,5 +', value: 4.5 }] as const;
export const TYPE_LABELS: Record<SpotType, string> = { four: 'Restaurant', grill: 'Rôtisserie & grill', lounge: 'Lounge & bar-grill', boucher: 'Boucherie-charcuterie', traiteur: 'Traiteur & événements' };

export type Criteria = {
  maxDistance: number | null;
  minRating: number;
  openNow: boolean;
  openLate: boolean;
  delivery: boolean;
  takeaway: boolean;
  budgets: Budget[];
  types: SpotType[];
  dishes: string[];
  communes: string[];
  equipments: Equipment[];
};

export const NO_CRITERIA: Criteria = {
  maxDistance: null, minRating: 0, openNow: false, openLate: false, delivery: false, takeaway: false,
  budgets: [], types: [], dishes: [], communes: [], equipments: [],
};

export const toggleIn = <T,>(list: T[], value: T) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

export const activeCount = (c: Criteria) =>
  [c.maxDistance !== null, c.minRating > 0, c.openNow, c.openLate, c.delivery, c.takeaway].filter(Boolean).length +
  c.budgets.length + c.types.length + c.dishes.length + c.communes.length + c.equipments.length;

/** « Ferme tard » : ouvert après 23 h au moins un jour de la semaine. */
export const opensLate = (s: Spot) => s.hours.some((d) => d !== null && d.close > 23);

/**
 * Dans un même groupe (types, budgets, plats, communes) les choix s’additionnent ;
 * les groupes entre eux se cumulent. Chaque équipement coché est exigé.
 */
export function filterSpots(spots: Spot[], c: Criteria, now: Date, origin: LatLng) {
  return spots.filter(
    (s) =>
      (c.maxDistance === null || distanceMeters(origin, s) <= c.maxDistance) &&
      s.rating >= c.minRating &&
      (!c.openNow || openStatus(s, now).open) &&
      (!c.openLate || opensLate(s)) &&
      (!c.delivery || s.delivery) &&
      (!c.takeaway || s.takeaway) &&
      (!c.budgets.length || BUDGETS.some((b) => c.budgets.includes(b.label) && s.priceMin <= b.max && s.priceMax >= b.min)) &&
      (!c.types.length || c.types.includes(s.type)) &&
      (!c.dishes.length || s.dishes.some((d) => c.dishes.includes(d.name))) &&
      (!c.communes.length || c.communes.includes(s.commune)) &&
      c.equipments.every((e) => s.equipments.includes(e)),
  );
}

export const SORTS = ['Distance', 'Note', "Ouverts d'abord"] as const;
export type Sort = (typeof SORTS)[number];

export function sortSpots(spots: Spot[], sort: Sort, now: Date, origin: LatLng) {
  const near = (a: Spot, b: Spot) => distanceMeters(origin, a) - distanceMeters(origin, b);
  return [...spots].sort((a, b) => {
    if (sort === 'Note') return b.rating - a.rating || b.reviews - a.reviews;
    if (sort === "Ouverts d'abord") return Number(openStatus(b, now).open) - Number(openStatus(a, now).open) || near(a, b);
    return near(a, b);
  });
}

/** Comparaison sans accents ni majuscules : « braise » trouve « braisé ». */
export const normalize = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ').toLowerCase().trim();

export function search(spots: Spot[], query: string, communeNames: readonly string[]) {
  const q = normalize(query);
  if (!q) return { spots: [], dishes: [], communes: [] };
  const has = (t: string) => normalize(t).includes(q);
  const found = spots.filter((s) => has(s.name) || has(s.commune) || has(TYPE_LABELS[s.type]) || s.dishes.some((d) => has(d.name)));

  const names = [...new Set(spots.flatMap((s) => s.dishes.map((d) => d.name)))].filter(has);
  const dishes = names.map((name) => {
    const prices = spots.flatMap((s) => s.dishes.filter((d) => d.name === name).map((d) => d.price));
    return { name, count: prices.length, from: Math.min(...prices) };
  });

  const countIn = (list: Spot[], commune: string) => list.filter((s) => s.commune === commune).length;
  const byName = communeNames.filter(has);
  // Sinon : les communes qui comptent le plus de résultats.
  const picked = byName.length
    ? byName
    : [...communeNames].filter((c) => countIn(found, c)).sort((a, b) => countIn(found, b) - countIn(found, a)).slice(0, 3);
  return { spots: found, dishes, communes: picked.map((name) => ({ name, count: countIn(spots, name) })) };
}

export type MapItem =
  | { kind: 'spot'; id: string; latitude: number; longitude: number; spot: Spot }
  | { kind: 'cluster'; id: string; latitude: number; longitude: number; count: number };

/** En dessous de ce zoom, on affiche toujours les spots un par un. */
const NO_CLUSTER_DELTA = 0.1;

/** Regroupe les spots proches quand la carte est dézoomée. */
export function clusterSpots(spots: Spot[], latitudeDelta: number): MapItem[] {
  const single = (spot: Spot): MapItem => ({ kind: 'spot', id: spot.id, latitude: spot.latitude, longitude: spot.longitude, spot });
  if (latitudeDelta <= NO_CLUSTER_DELTA) return spots.map(single);
  const radius = latitudeDelta / 10;
  const groups: Spot[][] = [];
  for (const spot of spots) {
    const group = groups.find((g) => Math.hypot(g[0].latitude - spot.latitude, g[0].longitude - spot.longitude) < radius);
    if (group) group.push(spot);
    else groups.push([spot]);
  }
  return groups.map((g) =>
    g.length === 1
      ? single(g[0])
      : {
          kind: 'cluster',
          id: `groupe-${g.map((s) => s.id).join('+')}`,
          latitude: g.reduce((t, s) => t + s.latitude, 0) / g.length,
          longitude: g.reduce((t, s) => t + s.longitude, 0) / g.length,
          count: g.length,
        },
  );
}

export const MIN_DELTA = 0.005;
export const MAX_DELTA = 0.5;
export function zoom(region: Region, factor: number): Region {
  const latitudeDelta = Math.min(MAX_DELTA, Math.max(MIN_DELTA, region.latitudeDelta * factor));
  const k = latitudeDelta / region.latitudeDelta;
  return { ...region, latitudeDelta, longitudeDelta: region.longitudeDelta * k };
}
export const regionAround = (c: LatLng, delta = 0.095): Region => ({ latitude: c.latitude, longitude: c.longitude, latitudeDelta: delta, longitudeDelta: delta });
