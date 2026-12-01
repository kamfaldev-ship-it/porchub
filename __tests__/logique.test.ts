import { activeCount, clusterSpots, Criteria, distanceMeters, filterSpots, formatDistance, formatPrice, MAX_DELTA, MIN_DELTA, NO_CRITERIA, openStatus, opensLate, regionAround, search, sortSpots, zoom } from '@/data/logic';
import { COMMUNE_CENTERS, Spot, SPOTS } from '@/data/spots';
import { COMMUNES } from '@/state/preferences';
import { parseRecents } from '@/state/search';

const spot = (id: string) => SPOTS.find((s) => s.id === id)!;
const at = (iso: string) => new Date(`${iso}Z`);
// 26/11/2026 = jeudi ; 28 = samedi ; 29 = dimanche ; 30 = lundi.

test('horaires : bornes d’ouverture et de fermeture', () => {
  const awa = spot('tantie-awa');
  expect(openStatus(awa, at('2026-11-26T10:59:00'))).toEqual({ open: false, until: null });
  expect(openStatus(awa, at('2026-11-26T11:00:00'))).toEqual({ open: true, until: 23 });
  expect(openStatus(awa, at('2026-11-26T23:00:00')).open).toBe(false);
});

test('horaires : après minuit, et jour de fermeture', () => {
  const awa = spot('tantie-awa');
  // Samedi jusqu’à 1 h : encore ouvert dimanche à 0 h 30, bien que dimanche soit fermé.
  expect(openStatus(awa, at('2026-11-29T00:30:00'))).toEqual({ open: true, until: 1 });
  expect(openStatus(awa, at('2026-11-29T01:00:00')).open).toBe(false);
  expect(openStatus(awa, at('2026-11-29T20:00:00')).open).toBe(false);
});

const soir = at('2026-11-26T19:00:00');
const cocody = COMMUNE_CENTERS.Cocody;
const find = (patch: Partial<Criteria>) => filterSpots(SPOTS, { ...NO_CRITERIA, ...patch }, soir, cocody);

test('filtres : sans critère tout est rendu ; les types s’additionnent', () => {
  expect(find({})).toHaveLength(SPOTS.length);
  expect([...new Set(find({ types: ['braise', 'maquis'] }).map((s) => s.type))].sort()).toEqual(['braise', 'maquis']);
});

test.each<[string, Partial<Criteria>, (s: Spot) => boolean]>([
  ['ouvert maintenant', { openNow: true }, (s) => openStatus(s, soir).open],
  ['ferme tard', { openLate: true }, opensLate],
  ['livraison', { delivery: true }, (s) => s.delivery],
  ['à emporter', { takeaway: true }, (s) => s.takeaway],
  ['distance', { maxDistance: 2000 }, (s) => distanceMeters(cocody, s) <= 2000],
  ['note', { minRating: 4.5 }, (s) => s.rating >= 4.5],
  ['plat', { dishes: ['Kédjenou de porc'] }, (s) => s.dishes.some((d) => d.name === 'Kédjenou de porc')],
  ['commune', { communes: ['Marcory'] }, (s) => s.commune === 'Marcory'],
  ['équipements (tous exigés)', { equipments: ['Climatisé', 'Wi-Fi'] }, (s) => s.equipments.includes('Climatisé') && s.equipments.includes('Wi-Fi')],
  ['petit budget', { budgets: ['Moins de 2 000 F'] }, (s) => s.priceMin < 2000],
  ['gros budget', { budgets: ['Plus de 5 000 F'] }, (s) => s.priceMax > 5000],
])('filtre « %s » : exactement les bons spots', (_nom, patch, rule) => {
  const expected = SPOTS.filter(rule).map((s) => s.id);
  expect(expected.length).toBeGreaterThan(0);
  expect(expected.length).toBeLessThan(SPOTS.length);
  expect(find(patch).map((s) => s.id)).toEqual(expected);
});

test('les critères de groupes différents se cumulent, et sont comptés', () => {
  const patch: Partial<Criteria> = { types: ['maquis'], communes: ['Cocody'] };
  expect(find(patch).map((s) => s.id)).toEqual(['maquis-angre']);
  expect(activeCount({ ...NO_CRITERIA, ...patch, openNow: true })).toBe(3);
  expect(activeCount(NO_CRITERIA)).toBe(0);
});

test('tris : distance, note, ouverts d’abord, sans modifier la liste d’origine', () => {
  const before = SPOTS.map((s) => s.id);
  const near = sortSpots(SPOTS, 'Distance', soir, cocody).map((s) => distanceMeters(cocody, s));
  expect(near).toEqual([...near].sort((a, b) => a - b));
  const notes = sortSpots(SPOTS, 'Note', soir, cocody).map((s) => s.rating);
  expect(notes).toEqual([...notes].sort((a, b) => b - a));
  const open = sortSpots(SPOTS, "Ouverts d'abord", soir, cocody).map((s) => openStatus(s, soir).open);
  expect(open.lastIndexOf(true)).toBeLessThan(open.indexOf(false));
  expect(SPOTS.map((s) => s.id)).toEqual(before);
});

test('recherche : sans accents ni majuscules, spots, plats et communes', () => {
  const r = search(SPOTS, '  BRAISE ', COMMUNES);
  expect(r.spots.map((s) => s.id)).toContain('tantie-awa');
  expect(r.dishes).toEqual([expect.objectContaining({ name: 'Porc braisé', from: 1800 })]);
  expect(r.communes.length).toBeGreaterThan(0);
  expect(search(SPOTS, 'attecoube', COMMUNES).communes).toEqual([{ name: 'Attécoubé', count: 1 }]);
  expect(search(SPOTS, "porc d'or", COMMUNES).spots.map((s) => s.id)).toEqual(['porc-dor']);
});

test.each(['', '   ', 'maquis rose', '(.*', '<script>'])('recherche « %s » : aucun résultat, sans erreur', (q) => {
  expect(search(SPOTS, q, COMMUNES)).toEqual({ spots: [], dishes: [], communes: [] });
});

test('historique abîmé : ignoré', () => {
  expect(parseRecents('{oups')).toEqual([]);
  expect(parseRecents('{"a":1}')).toEqual([]);
  expect(parseRecents('["a",2,"b"]')).toEqual(['a', 'b']);
});

test('regroupement : aucun spot perdu, et aucun groupe en vue rapprochée', () => {
  for (const delta of [0.05, 0.14, 0.3, 0.5]) {
    const items = clusterSpots(SPOTS, delta);
    expect(items.reduce((n, i) => n + (i.kind === 'cluster' ? i.count : 1), 0)).toBe(SPOTS.length);
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
  }
  expect(clusterSpots(SPOTS, 0.05).every((i) => i.kind === 'spot')).toBe(true);
  expect(clusterSpots(SPOTS, 0.5).some((i) => i.kind === 'cluster')).toBe(true);
});

test('zoom : limité dans les deux sens', () => {
  let r = regionAround(COMMUNE_CENTERS.Cocody);
  for (let i = 0; i < 20; i++) r = zoom(r, 0.5);
  expect(r.latitudeDelta).toBeCloseTo(MIN_DELTA);
  for (let i = 0; i < 20; i++) r = zoom(r, 2);
  expect(r.latitudeDelta).toBeCloseTo(MAX_DELTA);
  expect(r.longitudeDelta).toBeCloseTo(MAX_DELTA);
});

test('formats français et données de test cohérentes', () => {
  expect(formatDistance(647)).toBe('650 m');
  expect(formatDistance(998)).toBe('1,0 km');
  expect(formatDistance(2340)).toBe('2,3 km');
  expect(formatPrice(2500)).toBe('2 500');
  expect(new Set(SPOTS.map((s) => s.id)).size).toBe(SPOTS.length);
  expect(COMMUNES.every((c) => COMMUNE_CENTERS[c])).toBe(true);
  expect(SPOTS.every((s) => s.phone === null && s.hours.length === 7)).toBe(true);
});
