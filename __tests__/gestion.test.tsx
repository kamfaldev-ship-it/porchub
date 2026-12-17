/** Espace vendeur : calculs et écrans de gestion. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Linking } from 'react-native';
import { resetTracking, track } from '@/data/events';
import { averagePlatPrice, countedShares, kindOf, menuSections, parseMenuItems, weekHours } from '@/data/details';
import { openStatus } from '@/data/logic';
import { server } from '@/data/server';
import { addDays, dailyViews, frenchDay, itemError, notices, parseSpace, periodTotal, rangeError, removeItem, reviewsFor, Stat, timeAgo, todayStatus, unreadCount, VendorSpace } from '@/data/space';
import { Spot, SPOTS } from '@/data/spots';
import { SUPPORT } from '@/data/support';

const PHONE = '0700000001';
// Jeudi 26 novembre 2026, 19 h à Abidjan.
const NOW = new Date('2026-11-26T19:00:00Z');
const TODAY = '2026-11-26';
const ALL_WEEK = Array(7).fill({ open: 11, close: 23 });

const RAW = {
  spot: {
    id: 'v-1', name: 'Chez Test', type: 'lounge', commune: 'Cocody', address: 'Rue des tests', landmark: '', phone: '+2250700000009', hours: ALL_WEEK,
    price_min: 1000, price_max: 6000, dishes: [{ name: 'Kédjenou', price: 4000 }, { name: 'Alloco', price: 1000 }],
    menu: [{ name: 'Alloco', price: 1000 }, { name: 'Kédjenou', price: 4000 }], published: true, closed_until: null, pending_identity: null, published_at: '2026-11-20T10:00:00Z',
  },
  reviews: [
    { id: 'r1', author: 'Aya K.', commune: 'Cocody', stars: 5, body: 'Très tendre.', created_at: '2026-11-26T17:00:00Z', updated_at: '2026-11-26T17:00:00Z', reply: '' },
    { id: 'r2', author: 'Moussa T.', commune: '', stars: 2, body: 'Service lent.', created_at: '2026-11-10T12:00:00Z', updated_at: '2026-11-10T12:00:00Z', reply: 'Désolé !' },
  ],
  stats: [
    { day: TODAY, kind: 'view', n: 30 }, { day: '2026-11-20', kind: 'view', n: 20 }, { day: '2026-11-19', kind: 'view', n: 40 },
    { day: TODAY, kind: 'call', n: 3 }, { day: TODAY, kind: 'piratage', n: 9 },
  ],
};
const SPACE = parseSpace(RAW)!;

const press = async (name: string | RegExp, role: 'button' | 'switch' | 'tab' | 'radio' = 'button') => { await fireEvent.press(await screen.findByRole(role, { name })); };
const type = async (label: string, value: string) => { await fireEvent.changeText(screen.getByLabelText(label), value); };
const wait = async (ms = 0) => { await act(async () => { jest.advanceTimersByTime(ms); }); await act(async () => {}); };
const sees = (t: string | RegExp) => screen.queryAllByText(t).length > 0;

let space: VendorSpace | null | undefined;
const online = (fakes: Record<string, (...args: never[]) => unknown> = {}) => {
  const remote = server();
  jest.replaceProperty(remote, 'online', true);
  const done = async () => ({ ok: true as const });
  const all = {
    spots: async () => undefined, spotReviews: async () => [], myReviews: async () => [], blocks: async () => [], library: async () => null,
    saveLibrary: async () => true, mySpot: async () => null, replies: async () => [], recordEvent: async () => {}, vendorSpace: async () => space,
    saveHours: done, closeSpot: done, saveMenu: done, savePhone: done, requestIdentity: done, replyToReview: done, report: done, ...fakes,
  };
  const spies = {} as Record<string, jest.SpyInstance>;
  for (const [name, fn] of Object.entries(all)) spies[name] = jest.spyOn(remote, name as 'spots').mockImplementation(fn as never);
  return spies;
};

const start = async (url: string, session: string | null = PHONE) => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
  await AsyncStorage.clear();
  await AsyncStorage.setItem('porchub.moi.v1', JSON.stringify({ session }));
  await renderRouter('src/app', { initialUrl: url });
  await wait();
};
beforeEach(() => { space = SPACE; resetTracking(); });
afterEach(() => jest.restoreAllMocks());

describe('calculs', () => {
  test('la réponse du serveur est relue ; le plat phare est retrouvé dans le menu', () => {
    expect(SPACE.spot).toMatchObject({ phone: '0700000009', star: 1, closedUntil: null, pendingIdentity: null });
    expect(SPACE.stats).toHaveLength(4);
    expect(parseSpace(null)).toBeNull();
    expect(parseSpace({ spot: { id: 'v-2', name: 'Sans menu', dishes: [{ name: 'Alloco', price: 1000 }], menu: null }, reviews: null, stats: 'x' })).toMatchObject({ spot: { menu: [{ name: 'Alloco', price: 1000 }], star: 0 }, reviews: [], stats: [] });
  });

  test('totaux de période, évolution et vues par jour', () => {
    expect(periodTotal(SPACE.stats, 'view', 7, TODAY)).toEqual({ current: 50, change: 25 });
    expect(periodTotal(SPACE.stats, 'view', 30, TODAY)).toEqual({ current: 90, change: null });
    expect(periodTotal(SPACE.stats as Stat[], 'favorite', 7, TODAY)).toEqual({ current: 0, change: null });
    const bars = dailyViews(SPACE.stats, TODAY);
    expect(bars.map((b) => b.n)).toEqual([20, 0, 0, 0, 0, 0, 30]);
    expect(bars.map((b) => b.letter).join('')).toBe('VSDLMMJ');
  });

  test('fermeture décidée par le vendeur : tout de suite, jusqu’au dernier jour inclus', () => {
    const spot = { ...SPOTS[0], hours: Array(7).fill({ open: 11, close: 26 }) } as Spot;
    const at = (iso: string, closedUntil: string | null) => openStatus({ ...spot, closedUntil }, new Date(iso)).open;
    expect(at('2026-11-26T19:00:00Z', null)).toBe(true);
    expect(at('2026-11-26T19:00:00Z', TODAY)).toBe(false);
    expect(at('2026-11-27T19:00:00Z', TODAY)).toBe(true);
    expect(at('2026-11-26T01:00:00Z', TODAY)).toBe(false);
    // La soirée d'un jour fermé ne continue pas après minuit.
    expect(at('2026-11-27T01:00:00Z', TODAY)).toBe(false);
    expect(weekHours({ ...spot, closedUntil: TODAY }, NOW).find((d) => d.today)).toMatchObject({ label: 'Fermé exceptionnellement', closed: true });
    expect(todayStatus(SPACE.spot, NOW).title).toBe('Ouvert jusqu’à 23 h');
    expect(todayStatus({ ...SPACE.spot, closedUntil: TODAY }, NOW)).toMatchObject({ forced: true, title: 'Fermé aujourd’hui' });
    expect(todayStatus({ ...SPACE.spot, closedUntil: addDays(TODAY, 5) }, NOW).title).toBe('Fermé jusqu’au 1er décembre');
    expect(frenchDay('2026-12-02')).toBe('2 décembre');
  });

  test('avis filtrés, nouvelles non lues, ancienneté', () => {
    expect(reviewsFor(SPACE.reviews, 'Sans réponse').map((r) => r.id)).toEqual(['r1']);
    expect(reviewsFor(SPACE.reviews, '3 et moins').map((r) => r.id)).toEqual(['r2']);
    const list = notices(SPACE);
    expect(list.map((n) => n.id)).toEqual(['avis-r1', 'en-ligne', 'avis-r2']);
    expect(unreadCount(list, Date.parse('2026-11-15T00:00:00Z'))).toBe(2);
    expect(timeAgo(NOW.getTime() - 5 * 60000, NOW)).toBe('il y a 5 min');
    expect(timeAgo(Date.parse('2026-11-26T17:00:00Z'), NOW)).toBe('il y a 2 h');
    expect(timeAgo(Date.parse('2026-11-25T10:00:00Z'), NOW)).toBe('hier');
  });

  test('la répartition des notes d’un vrai spot n’est jamais inventée', () => {
    expect(countedShares([5, 2], 2)).toEqual([50, 0, 0, 50, 0]);
    expect(countedShares([5], 2)).toBeNull();
    expect(countedShares([], 0)).toBeNull();
  });

  test('menu et prix vérifiés ; l’étoile reste sur le même plat', () => {
    expect(itemError({ name: 'Porc', price: '3500' })).toBeNull();
    for (const bad of [{ name: 'a', price: '500' }, { name: 'Porc', price: '' }, { name: 'Porc', price: '50' }, { name: 'Porc', price: '999999' }]) expect(itemError(bad)).toBeTruthy();
    expect(rangeError('500', '900')).toBeNull();
    for (const [a, b] of [['900', '500'], ['', '500'], ['50', '500']]) expect(rangeError(a, b)).toBeTruthy();
    const menu = [{ name: 'a', price: 1 }, { name: 'b', price: 2 }, { name: 'c', price: 3 }];
    expect(removeItem(menu, 2, 0).star).toBe(1);
    expect(removeItem(menu, 1, 1).star).toBe(0);
    expect(removeItem(menu, 0, 2).star).toBe(0);
  });

  test('compteurs : jamais pour un spot d’essai, une seule fois par spot et par geste', () => {
    const spy = jest.spyOn(server(), 'recordEvent').mockResolvedValue();
    track(SPOTS[0], 'view');
    const real = { ...SPOTS[0], id: 'v-1', isTest: false };
    track(real, 'view');
    track(real, 'view');
    track(real, 'call');
    expect(spy.mock.calls).toEqual([['v-1', 'view'], ['v-1', 'call']]);
  });
});

describe('écrans de gestion', () => {
  test('sans compte : connexion ; sans spot en ligne : page de suivi ; serveur muet : réessayer', async () => {
    online();
    await start('/vendeur/gestion', null);
    expect(screen.getByLabelText('Ton numéro WhatsApp')).toBeTruthy();
    space = null;
    await start('/vendeur/gestion');
    expect(sees('Pas encore de spot')).toBe(true);
    space = undefined;
    await start('/vendeur/gestion/menu');
    expect(sees('Impossible de charger')).toBe(true);
    space = SPACE;
    await press('Réessayer');
    await wait();
    expect(sees('Menu et prix')).toBe(true);
  });

  test('13 · tableau de bord : vrais chiffres, bascule 7 et 30 jours, onglets', async () => {
    online();
    await start('/vendeur/gestion');
    expect(sees('+25 % sur 7 j')).toBe(true);
    expect(sees('30 j : 90')).toBe(true);
    expect(sees('3,5')).toBe(true);
    expect(sees('2 avis · +1 cette semaine')).toBe(true);
    await press('30 jours');
    expect(sees('7 j : 50')).toBe(true);
    await press('Onglet Ma fiche', 'tab');
    await wait();
    expect(sees('Ouvert jusqu’à 23 h')).toBe(true);
  });

  test('14 · fermer et rouvrir ; le numéro est vérifié avant l’envoi', async () => {
    const spies = online();
    await start('/vendeur/gestion/fiche');
    await press('Spot ouvert', 'switch');
    await wait();
    expect(spies.closeSpot).toHaveBeenLastCalledWith(TODAY);
    await press(/Téléphone et WhatsApp/);
    await type('Numéro (facultatif)', '12345');
    await press('Enregistrer le numéro');
    expect(sees(/10 chiffres qui commence par 0/)).toBe(true);
    expect(spies.savePhone).not.toHaveBeenCalled();
    await type('Numéro (facultatif)', '0500000001');
    await press('Enregistrer le numéro');
    await wait();
    expect(spies.savePhone).toHaveBeenLastCalledWith('0500000001');
  });

  test('15 · horaires enregistrés ; une erreur du serveur reste affichée avec la saisie', async () => {
    const spies = online({ saveHours: async () => ({ ok: false, message: 'Pas de réponse du serveur.' }) });
    await start('/vendeur/gestion/horaires');
    await press('Lundi ouvert', 'switch');
    await press('Enregistrer');
    await wait();
    expect(sees('Pas de réponse du serveur.')).toBe(true);
    expect(spies.saveHours.mock.calls[0][0][1]).toBeNull();
    expect(screen.getByRole('button', { name: 'Lundi : Fermé' })).toBeTruthy();
    await press('Fermeture exceptionnelle');
    await press('3 jours');
    await wait();
    expect(spies.closeSpot).toHaveBeenLastCalledWith('2026-11-28');
  });

  test('16 · menu : ajouter, choisir le plat phare, retirer, enregistrer', async () => {
    const spies = online();
    await start('/vendeur/gestion/menu');
    await press('Ajouter un plat');
    await press('Ajouter');
    expect(sees('Écris le nom du plat.')).toBe(true);
    await type('Nom du plat', 'Côtes grillées');
    await type('Prix (F)', '3 000');
    await press('Ajouter');
    await press('Choisir Côtes grillées comme plat phare');
    await press('Modifier Alloco');
    await press('Retirer ce plat');
    await type('Jusqu’à (F)', '100');
    await press('Enregistrer');
    expect(sees('Le premier prix doit être le plus petit.')).toBe(true);
    expect(spies.saveMenu).not.toHaveBeenCalled();
    await type('Jusqu’à (F)', '7000');
    await press('Enregistrer');
    await wait();
    expect(spies.saveMenu).toHaveBeenLastCalledWith([{ name: 'Kédjenou', price: 4000 }, { name: 'Côtes grillées', price: 3000 }], 1, 1000, 7000);
  });

  test('menu complet : rubriques relues sans rien inventer', () => {
    const menu = parseMenuItems([
      { name: 'Porc rôti', price: 4000, note: '  Servi avec alloco ou frites  ' }, { name: 'Alloco', price: 1000, kind: 'accompagnement' },
      { name: 'Vody', price: 500, kind: 'boisson', note: '33 cl' }, { name: 'Mystère', price: 300, kind: 'alcool' }, { name: 'Sans prix' }, 'x', { name: 'Plat écrit', price: 900, kind: 'plat', note: ' ' },
    ]);
    expect(menu).toEqual([
      { name: 'Porc rôti', price: 4000, note: 'Servi avec alloco ou frites' }, { name: 'Alloco', price: 1000, kind: 'accompagnement' },
      { name: 'Vody', price: 500, kind: 'boisson', note: '33 cl' }, { name: 'Mystère', price: 300 }, { name: 'Plat écrit', price: 900 },
    ]);
    expect(menu.map(kindOf)).toEqual(['plat', 'accompagnement', 'boisson', 'plat', 'plat']);
    expect(menuSections(menu).map((x) => [x.title, x.items.length])).toEqual([['Plats', 3], ['Accompagnements', 1], ['Boissons', 1]]);
    expect(parseMenuItems(null)).toEqual([]);
    expect(parseSpace({ ...RAW, spot: { ...RAW.spot, menu: [{ name: 'Alloco', price: 1000, kind: 'accompagnement' }, { name: 'Kédjenou', price: 4000 }] } })?.spot.menu).toEqual([{ name: 'Alloco', price: 1000, kind: 'accompagnement' }, { name: 'Kédjenou', price: 4000 }]);
  });

  test('prix moyen : les plats seulement, arrondi à 50 F ; à défaut la fiche rapide', () => {
    const base = SPOTS.find((x) => x.id === 'tantie-awa')!;
    const spot = (menu: Spot['menu'], dishes: Spot['dishes'] = []) => ({ ...base, id: 'autre-spot', menu, dishes });
    expect(averagePlatPrice(spot([{ name: 'A', price: 3000 }, { name: 'B', price: 4010 }, { name: 'Vody', price: 500, kind: 'boisson' }, { name: 'Alloco', price: 1000, kind: 'accompagnement' }]))).toBe(3500);
    expect(averagePlatPrice(spot(undefined, [{ name: 'Seul', price: 3520 }]))).toBe(3500);
    expect(averagePlatPrice(spot([{ name: 'Vody', price: 500, kind: 'boisson' }], [{ name: 'Alloco', price: 1000 }]))).toBe(1000);
    expect(averagePlatPrice({ ...base, id: 'autre-spot', menu: [], dishes: [] })).toBeNull();
  });

  test('menu complet : messages par rubrique ; l’étoile retombe sur un plat', () => {
    expect(itemError({ name: '', price: '500' }, 'boisson')).toBe('Écris le nom de la boisson.');
    expect(itemError({ name: 'x', price: '500' }, 'accompagnement')).toBe('Écris le nom de l’accompagnement.');
    expect(itemError({ name: 'Vody', price: '500', note: 'x'.repeat(81) }, 'boisson')).toMatch(/précision est trop longue/);
    expect(itemError({ name: 'Vody', price: '500', note: '33 cl' }, 'boisson')).toBeNull();
    const menu = [{ name: 'Vody', price: 500, kind: 'boisson' as const }, { name: 'Porc', price: 4000 }, { name: 'Alloco', price: 1000, kind: 'accompagnement' as const }, { name: 'Côtes', price: 3500 }];
    expect(removeItem(menu, 1, 1)).toEqual({ menu: [menu[0], menu[2], menu[3]], star: 2 });
    expect(removeItem(menu, 1, 0).star).toBe(0);
    expect(removeItem(menu.slice(0, 3), 1, 1).star).toBe(0);
  });

  test('16 · menu complet : boissons et accompagnements avec idées et précisions', async () => {
    const spies = online();
    await start('/vendeur/gestion/menu');
    for (const title of ['Plats', 'Accompagnements', 'Boissons', 'Desserts']) expect(screen.getByRole('header', { name: title })).toBeTruthy();
    await press('Ajouter une boisson');
    await press('Ajouter');
    expect(sees('Écris le nom de la boisson.')).toBe(true);
    await press('Choisir Vody');
    expect(screen.getByLabelText('Nom de la boisson').props.value).toBe('Vody');
    await type('Prix (F)', '500');
    await type('Format (facultatif)', '33 cl');
    await press('Ajouter');
    await press('Ajouter un accompagnement');
    await press('Choisir Alloco');
    await type('Prix (F)', '1000');
    await press('Ajouter');
    await press('Modifier Kédjenou');
    await type('Servi avec (facultatif)', 'Alloco, frites ou igname');
    await press('Valider le plat');
    expect(sees('Vody')).toBe(true);
    expect(sees('33 cl')).toBe(true);
    await press('Enregistrer');
    await wait();
    expect(spies.saveMenu).toHaveBeenLastCalledWith([
      { name: 'Alloco', price: 1000 }, { name: 'Kédjenou', price: 4000, note: 'Alloco, frites ou igname' },
      { name: 'Vody', price: 500, kind: 'boisson', note: '33 cl' }, { name: 'Alloco', price: 1000, kind: 'accompagnement' },
    ], 1, 1000, 6000);
  });

  test('nom et adresse : envoyés pour vérification', async () => {
    const spies = online();
    await start('/vendeur/gestion/coordonnees');
    await type('Nom du spot', 'x');
    await press('Envoyer pour vérification');
    expect(sees('Écris le nom de ton spot.')).toBe(true);
    await type('Nom du spot', '  Nouveau nom ');
    await press('Envoyer pour vérification');
    await wait();
    expect(spies.requestIdentity).toHaveBeenLastCalledWith({ name: 'Nouveau nom', commune: 'Cocody', address: 'Rue des tests', landmark: '' });
  });

  test('18 et 19 · filtrer puis répondre, une seule fois même avec un double toucher', async () => {
    let finish = () => {};
    const spies = online({ replyToReview: () => new Promise((resolve) => { finish = () => resolve({ ok: true }); }) });
    await start('/vendeur/gestion/avis');
    expect(sees('2 avis · 3,5 de moyenne')).toBe(true);
    await press('Sans réponse · 1');
    expect(sees('Service lent.')).toBe(false);
    await press('Répondre');
    await wait();
    await press('Publier la réponse');
    expect(sees('Écris ta réponse.')).toBe(true);
    await press('À bientôt');
    await press('Publier la réponse');
    await fireEvent.press(screen.getByRole('button', { name: 'Envoi…' }));
    expect(spies.replyToReview).toHaveBeenCalledTimes(1);
    expect(spies.replyToReview).toHaveBeenLastCalledWith('r1', 'À bientôt !');
    await act(async () => finish());
    await wait();
    expect(sees('2 avis · 3,5 de moyenne')).toBe(true);
  });

  test('20 · signaler un avis avec un motif', async () => {
    const spies = online();
    await start('/vendeur/gestion/signaler?avis=r2');
    expect(screen.getByRole('button', { name: 'Envoyer le signalement' })).toBeDisabled();
    await press('Informations fausses sur mon spot', 'radio');
    await press('Envoyer le signalement');
    await wait();
    expect(spies.report).toHaveBeenLastCalledWith('v-1', 'Informations fausses sur mon spot', 'r2');
    expect(sees('Signalement envoyé')).toBe(true);
  });

  test('un avis disparu renvoie à la liste', async () => {
    online();
    await start('/vendeur/gestion/repondre?avis=inconnu');
    expect(sees('2 avis · 3,5 de moyenne')).toBe(true);
  });

  test('33 à 36 · compte, notifications lues, aide sans numéro inventé, conditions sans paiement', async () => {
    online();
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await start('/vendeur/gestion/compte');
    expect(screen.getByRole('button', { name: 'Notifications : 3' })).toBeTruthy();
    await press('Notifications : 3');
    await wait();
    expect(sees('Nouvel avis 5 étoiles de Aya K.')).toBe(true);
    await press('Retour');
    await wait();
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeTruthy();
    await press('Aide et contact');
    // WhatsApp et appel du support : même numéro, celui du propriétaire.
    await press('Écrire sur WhatsApp');
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith(`https://wa.me/${SUPPORT.whatsapp!.replace(/\D/g, '')}`);
    await press(/^Appeler le /);
    expect(open).toHaveBeenCalledTimes(2);
    expect(open).toHaveBeenLastCalledWith(`tel:${SUPPORT.phone}`);
    await press('Combien ça coûte ?');
    expect(sees(/gratuite/)).toBe(true);
    await press('Retour');
    await press('Conditions et confidentialité');
    await wait();
    expect(sees(/5 000 F par mois/)).toBe(false);
    expect(sees('Cette version est gratuite : aucun paiement n’est demandé.')).toBe(true);
  });

});

describe('offre du jour (vendeur)', () => {
  const live = { spotId: 'v-1', title: 'Menu du soir', details: '', price: 4000, oldPrice: 5000, discount: 1000, endsAt: NOW.getTime() + 2 * 3600e3 };

  test('publier : réduction en francs (montants rapides), puis ancien / nouveau prix, puis arrêter', async () => {
    let current: typeof live | null = null;
    const publishOffer = jest.fn(async () => ({ ok: true as const }));
    const stopOffer = jest.fn(async () => ({ ok: true as const }));
    online({ myOffer: async () => current, publishOffer, stopOffer });
    await start('/vendeur/gestion/offre');
    await press('Publier l’offre');
    expect(sees(/quelques mots/)).toBe(true);
    await type('Ce qui est en promotion', 'Braisé');
    await press('Publier l’offre');
    expect(sees(/réduction en francs/)).toBe(true);
    expect(publishOffer).not.toHaveBeenCalled();
    await press(/^-2.000 F$/);
    await press('12 h');
    await press('Publier l’offre');
    await wait();
    expect(publishOffer).toHaveBeenCalledWith({ title: 'Braisé', details: '', oldPrice: null, price: null, discount: 2000 }, 12);
    // Ancien / nouveau prix.
    await press('Ancien / nouveau prix');
    await type('Ce qui est en promotion', 'Menu du soir');
    await type('Ancien prix (francs)', '5000');
    await type('Nouveau prix (francs)', '5000');
    await press('Remplacer mon offre').catch(async () => press('Publier l’offre'));
    expect(sees(/plus bas que l’ancien/)).toBe(true);
    await type('Nouveau prix (francs)', '4000');
    current = live;
    await press('Publier l’offre').catch(async () => press('Remplacer mon offre'));
    await wait();
    expect(publishOffer).toHaveBeenLastCalledWith({ title: 'Menu du soir', details: '', oldPrice: 5000, price: 4000, discount: null }, 12);
    expect(sees(/EN LIGNE · ENCORE 2 H/)).toBe(true);
    expect(sees(/5.000 F → 4.000 F/)).toBe(true);
    current = null;
    await press('Arrêter l’offre');
    await wait();
    expect(stopOffer).toHaveBeenCalledTimes(1);
    expect(sees(/EN LIGNE/)).toBe(false);
  });

  test('refus du serveur (5 offres par jour) : le message s’affiche', async () => {
    online({ myOffer: async () => null, publishOffer: async () => ({ ok: false as const, message: 'Tu as déjà publié 5 offres aujourd’hui. Reviens demain.' }) });
    await start('/vendeur/gestion/offre');
    await type('Ce qui est en promotion', 'Poulet offert');
    await press(/^-500 F$/);
    await press('Publier l’offre');
    await wait();
    expect(sees('Tu as déjà publié 5 offres aujourd’hui. Reviens demain.')).toBe(true);
  });

  test('« Ma fiche » mène à l’offre du jour', async () => {
    online({ myOffer: async () => null });
    await start('/vendeur/gestion/fiche');
    await press('Offre du jour');
    await wait();
    expect(screen).toHavePathname('/vendeur/gestion/offre');
  });
});
