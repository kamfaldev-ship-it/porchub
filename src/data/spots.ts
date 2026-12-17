import type { MenuItem } from './details';
/** Données FICTIVES de test (noms repris des maquettes). Elles seront remplacées par Supabase. */
/** Les 5 catégories (positionnement premium) : restaurant, rôtisserie & grill, lounge, boucherie-charcuterie, traiteur. */
export const SPOT_TYPES = ['four', 'grill', 'lounge', 'boucher', 'traiteur'] as const;
export type SpotType = (typeof SPOT_TYPES)[number];
export const isSpotType = (x: unknown): x is SpotType => typeof x === 'string' && (SPOT_TYPES as readonly string[]).includes(x);

/** Heures depuis minuit ; `close` > 24 signifie « après minuit ». `null` : fermé ce jour. Index 0 = dimanche. */
export type DayHours = { open: number; close: number } | null;

export const EQUIPMENTS = ['Climatisé', 'Parking', 'Terrasse', 'Wi-Fi', 'Paiement mobile'] as const;
export type Equipment = (typeof EQUIPMENTS)[number];
export const DISHES = ['Porc braisé', 'Kédjenou de porc', 'Côtes grillées', 'Choukouya', 'Brochettes'] as const;

export type Spot = {
  id: string;
  name: string;
  type: SpotType;
  commune: string;
  address: string;
  latitude: number;
  longitude: number;
  rating: number;
  reviews: number;
  priceMin: number;
  priceMax: number;
  dishes: { name: string; price: number }[];
  hours: DayHours[];
  delivery: boolean;
  takeaway: boolean;
  equipments: Equipment[];
  topRated: boolean;
  phone: string | null; // jamais de numéro inventé
  menu?: MenuItem[];
  /** `false` pour un vrai spot : aucun avis d'exemple ne doit alors s'afficher. */
  isTest?: boolean;
  /** Fermeture décidée par le vendeur, jusqu'à ce jour inclus (AAAA-MM-JJ). */
  closedUntil?: string | null;
};

const week = (open: number, close: number, weekendClose = close, sunday: DayHours = { open, close }): DayHours[] => {
  const d = { open, close };
  const we = { open, close: weekendClose };
  return [sunday, d, d, d, d, we, we];
};
const SOIR = week(11, 23, 25, null);
const TOUS_LES_JOURS = week(10, 24);
const MATINEE = week(7, 15);

const make = (id: string, name: string, type: SpotType, commune: string, latitude: number, longitude: number, rating: number, reviews: number, extra: Partial<Spot> = {}): Spot => ({
  id, name, type, commune, latitude, longitude, rating, reviews,
  address: `[ADRESSE], ${commune}`,
  priceMin: 2000,
  priceMax: 5000,
  dishes: [{ name: 'Porc braisé', price: 3500 }, { name: 'Alloco', price: 1000 }],
  hours: TOUS_LES_JOURS,
  delivery: false,
  takeaway: false,
  equipments: [],
  topRated: false,
  phone: null,
  ...extra,
});

export const SPOTS: Spot[] = [
  make('tantie-awa', 'Chez Tantie Awa', 'grill', 'Cocody', 5.3658, -3.9870, 4.8, 214, {
    priceMin: 2500, priceMax: 6000, hours: SOIR, topRated: true,
    dishes: [{ name: 'Porc braisé', price: 3500 }, { name: 'Kédjenou de porc', price: 4000 }, { name: 'Alloco', price: 1000 }], takeaway: true, equipments: ['Terrasse', 'Paiement mobile'] }),
  make('case-du-four', 'La Case du Four', 'four', 'Cocody', 5.3541, -3.9785, 4.7, 131, { delivery: true, topRated: true, takeaway: true, equipments: ['Climatisé', 'Parking', 'Wi-Fi'], priceMin: 3000, priceMax: 8000, dishes: [{ name: 'Côtes grillées', price: 4500 }, { name: 'Alloco', price: 1000 }] }),
  make('boucherie-riviera', 'Boucherie de la Riviera', 'boucher', 'Cocody', 5.3489, -3.9702, 4.3, 48, { hours: MATINEE, takeaway: true, equipments: ['Paiement mobile'], priceMin: 1500, priceMax: 4000, dishes: [{ name: 'Côtes grillées', price: 3000 }] }),
  make('maquis-angre', 'Le Lounge d’Angré', 'lounge', 'Cocody', 5.3905, -3.9903, 4.1, 66, { equipments: ['Terrasse', 'Parking'], dishes: [{ name: 'Choukouya', price: 3000 }, { name: 'Porc braisé', price: 3000 }] }),
  make('braise-express', 'Braise Express', 'grill', 'Abobo', 5.4180, -4.0205, 4.0, 22, { delivery: true, takeaway: true, priceMin: 1000, priceMax: 1800, dishes: [{ name: 'Brochettes', price: 1000 }, { name: 'Porc braisé', price: 1800 }] }),
  make('grille-dor', 'Le Grillé d’Or', 'grill', 'Yopougon', 5.3365, -4.0755, 3.9, 87, { equipments: ['Terrasse'], priceMin: 1500, priceMax: 4000, dishes: [{ name: 'Porc braisé', price: 2500 }, { name: 'Choukouya', price: 3000 }] }),
  make('porc-dor', 'Porc d’Or Plateau', 'four', 'Plateau', 5.3247, -4.0205, 4.5, 176, { delivery: true, equipments: ['Climatisé', 'Wi-Fi', 'Paiement mobile'], priceMin: 4000, priceMax: 12000, dishes: [{ name: 'Kédjenou de porc', price: 6000 }, { name: 'Côtes grillées', price: 7000 }] }),
  make('maman-adjoua', 'Maison Adjoua Traiteur', 'traiteur', 'Adjamé', 5.3590, -4.0235, 3.8, 34, { hours: MATINEE, takeaway: true, priceMin: 500, priceMax: 1500, dishes: [{ name: 'Brochettes', price: 500 }] }),
  make('boucherie-koffi', 'Boucherie Koffi', 'boucher', 'Treichville', 5.2945, -4.0095, 4.6, 98),
  make('chez-nanan', 'Nanan Lounge', 'lounge', 'Marcory', 5.3015, -3.9825, 4.4, 120),
  make('coin-du-porc', 'Le Coin du Porc', 'traiteur', 'Koumassi', 5.2925, -3.9520, 4.2, 57),
  make('grill-atchan', 'Grill Atchan', 'grill', 'Port-Bouët', 5.2575, -3.9265, 4.6, 41, { topRated: true }),
  make('four-attecoube', 'Le Four d’Attécoubé', 'four', 'Attécoubé', 5.3370, -4.0420, 4.0, 19),
];

export const COMMUNE_CENTERS: Record<string, { latitude: number; longitude: number }> = {
  Cocody: { latitude: 5.36, longitude: -3.987 },
  Yopougon: { latitude: 5.337, longitude: -4.071 },
  Marcory: { latitude: 5.303, longitude: -3.983 },
  Plateau: { latitude: 5.323, longitude: -4.021 },
  Treichville: { latitude: 5.294, longitude: -4.008 },
  Abobo: { latitude: 5.418, longitude: -4.02 },
  Koumassi: { latitude: 5.293, longitude: -3.953 },
  'Port-Bouët': { latitude: 5.257, longitude: -3.927 },
  Attécoubé: { latitude: 5.337, longitude: -4.041 },
  Adjamé: { latitude: 5.358, longitude: -4.024 },
  Anyama: { latitude: 5.496, longitude: -4.051 },
  Bingerville: { latitude: 5.358, longitude: -3.889 },
  Songon: { latitude: 5.335, longitude: -4.206 },
};
