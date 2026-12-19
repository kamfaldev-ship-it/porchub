/** Parcours vendeur : règles de saisie et écrans. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { dataMessage, parseSpot } from '@/data/remote';
import { auth } from '@/auth';
import { server } from '@/data/server';
import { dayHours, digits, EMPTY_DRAFT, MAX_SPOTS, parseSpotSummary, spotStatus, firstInvalidStep, hoursLabel, inAbidjan, parseDraft, parseMySpot, SpotDraft, stepError, toPayload } from '@/data/vendor';
import { SPOTS } from '@/data/spots';
import { parseSaved } from '@/state/vendor';

jest.mock('expo-location', () => ({ requestForegroundPermissionsAsync: jest.fn(), getCurrentPositionAsync: jest.fn(), Accuracy: { Balanced: 3 } }));
const Location = jest.requireMock('expo-location');

const PHONE = '0700000001';
const COMPLETE: SpotDraft = {
  ...EMPTY_DRAFT, name: 'Chez Test', type: 'lounge', commune: 'Cocody', address: 'Rue des tests',
  dishName: 'Porc braisé', dishPrice: '3500', priceMin: '1500', priceMax: '6000', position: { latitude: 5.361, longitude: -3.981 },
};

const press = async (name: string | RegExp, role: 'button' | 'switch' | 'tab' = 'button') => { await fireEvent.press(await screen.findByRole(role, { name })); };
const type = async (label: string, value: string) => { await fireEvent.changeText(screen.getByLabelText(label), value); };
const wait = async (ms = 0) => { await act(async () => { jest.advanceTimersByTime(ms); }); await act(async () => {}); };
const sees = (t: string | RegExp) => screen.queryAllByText(t).length > 0;

const start = async (url: string, options: { session?: string | null; draft?: Partial<SpotDraft>; adding?: boolean } = {}) => {
  const { session = PHONE, draft, adding } = options;
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-11-26T19:00:00Z'));
  await AsyncStorage.clear();
  await AsyncStorage.setItem('porchub.moi.v1', JSON.stringify({ session }));
  if (draft) await AsyncStorage.setItem('porchub.vendeur.v1', JSON.stringify({ owner: PHONE, draft: { ...EMPTY_DRAFT, ...draft }, ...(adding ? { adding } : {}) }));
  await renderRouter('src/app', { initialUrl: url });
  await wait();
};
const online = (fakes: Partial<ReturnType<typeof server>> = {}) => {
  const remote = server();
  jest.replaceProperty(remote, 'online', true);
  const all = {
    spots: async () => undefined, spotReviews: async () => [], myReviews: async () => [], blocks: async () => [], library: async () => null,
    saveLibrary: async () => true, mySpot: async () => null, submitSpot: async () => ({ ok: true as const }), mySpots: async () => [], switchSpot: async () => ({ ok: true as const }), ...fakes,
  };
  const spies = {} as Record<string, jest.SpyInstance>;
  for (const [name, fn] of Object.entries(all)) spies[name] = jest.spyOn(remote, name as 'spots').mockImplementation(fn as never);
  return spies;
};
afterEach(() => jest.restoreAllMocks());

describe('règles de saisie', () => {
  test('chaque étape bloque ce qui manque', () => {
    expect(firstInvalidStep(COMPLETE)).toBeNull();
    expect(firstInvalidStep(EMPTY_DRAFT)).toBe('spot');
    for (const bad of [{ name: ' a ' }, { commune: '' }, { address: '  ' }, { phone: '12345' }]) expect(stepError({ ...COMPLETE, ...bad }, 'spot')).toBeTruthy();
    expect(stepError({ ...COMPLETE, hours: Array(7).fill(null) }, 'horaires')).toBeTruthy();
    expect(stepError({ ...COMPLETE, type: null }, 'service')).toBeTruthy();
    expect(stepError({ ...COMPLETE, dineIn: false }, 'service')).toBeTruthy();
    for (const bad of [{ priceMin: '' }, { priceMin: '50' }, { priceMax: '999999' }, { priceMin: '7000' }])
      expect(stepError({ ...COMPLETE, ...bad }, 'prix')).toBeTruthy();
    // Le plat principal est obligatoire, avec son prix ; le reste du menu est facultatif.
    for (const bad of [{ dishName: '  ' }, { dishPrice: '' }, { dishPrice: '5' }, { dishPrice: '999999' }]) expect(stepError({ ...COMPLETE, ...bad }, 'menu')).toBeTruthy();
    expect(stepError({ ...COMPLETE, menu: [] }, 'menu')).toBeNull();
    expect(firstInvalidStep({ ...COMPLETE, dishName: '' })).toBe('menu');
    expect(stepError({ ...COMPLETE, position: null }, 'position')).toBeTruthy();
    expect(stepError({ ...COMPLETE, position: { latitude: 48.85, longitude: 2.35 } }, 'position')).toBeTruthy();
    expect(inAbidjan(COMPLETE.position!)).toBe(true);
  });

  test('une fermeture après minuit tombe le lendemain', () => {
    expect(dayHours(11, 1)).toEqual({ open: 11, close: 25 });
    expect(dayHours(11, 23)).toEqual({ open: 11, close: 23 });
    expect(dayHours(0, 0)).toEqual({ open: 0, close: 24 });
    expect(dayHours(-1, 24)).toEqual({ open: 23, close: 24 });
    expect(hoursLabel(dayHours(11, 1))).toBe('11 h – 1 h');
    expect(hoursLabel(dayHours(10, 0))).toBe('10 h – minuit');
    expect(hoursLabel(dayHours(7, 7))).toBe('24 h sur 24');
    expect(hoursLabel(null)).toBe('Fermé');
  });

  test('saisie nettoyée, brouillon abîmé réparé, envoi au format du serveur', () => {
    expect(digits('01 500 F')).toBe('1500');
    expect(parseDraft({ name: 3, type: 'braise', hours: [1], position: { latitude: 'x' } })).toEqual(EMPTY_DRAFT);
    expect(parseSaved('pas du json').owner).toBeNull();
    const payload = toPayload({ ...COMPLETE, name: '  Chez Test ', phone: '0700000009', dishName: '', dishPrice: '900' });
    expect(payload).toMatchObject({ name: 'Chez Test', phone: '+2250700000009', price_min: 1500, dish_name: '', dish_price: null, dine_in: true, latitude: 5.361 });
    // Le menu complet part avec le spot : plat principal d'abord. Menu inconnu (pas relu) : rien n'est envoyé.
    const alloco = { name: 'Alloco', price: 500, kind: 'accompagnement' as const };
    expect(toPayload({ ...COMPLETE, menu: [alloco] }).menu).toEqual([{ name: 'Porc braisé', price: 3500 }, alloco]);
    expect(toPayload(COMPLETE).menu).toEqual([{ name: 'Porc braisé', price: 3500 }]);
    expect('menu' in toPayload({ ...COMPLETE, menu: null })).toBe(false);
    expect(parseDraft({ ...COMPLETE, menu: [alloco, { name: 3 }] }).menu).toEqual([alloco]);
    expect(parseDraft({ ...COMPLETE, menu: null }).menu).toBeNull();
  });

  test('le spot relu depuis le serveur redonne la même saisie', () => {
    const full = { ...COMPLETE, phone: '0700000009', landmark: 'Pharmacie', menu: [{ name: 'Bissap', price: 500, kind: 'boisson' as const }, { name: 'Poulet braisé', price: 4000 }] };
    const p = toPayload(full);
    const row = { ...p, id: 'v-1', dishes: [{ name: p.dish_name, price: p.dish_price }], published: false, refusal: '' };
    expect(parseMySpot(row)).toEqual({ id: 'v-1', published: false, refusal: '', draft: full });
    // Pas de menu en base : rien à garder. Serveur pas encore à jour (menu pas relu) : inconnu, il ne sera pas écrasé.
    expect(parseMySpot({ ...row, menu: null })?.draft.menu).toEqual([]);
    const old: Record<string, unknown> = { ...row };
    delete old.menu;
    expect(parseMySpot(old)?.draft.menu).toBeNull();
    expect(parseMySpot({})).toBeNull();
  });

  test('les refus du serveur sont expliqués', () => {
    expect(dataMessage({ message: 'Spot déjà en ligne' })).toMatch(/déjà en ligne/);
    expect(dataMessage({ message: 'SPOT_INVALIDE price' })).toMatch(/refusée/);
    expect(dataMessage({ message: 'Pas d’avis sur son propre spot' })).toMatch(/propre spot/);
    expect(dataMessage({ code: 'PGRST202' })).toMatch(/pas encore activée/);
  });
});

describe('écrans', () => {
  test('présentation : gratuite, sans tarif ni paiement ; sans compte on crée son compte vendeur', async () => {
    await start('/vendeur', { session: null });
    expect(sees('Gratuit')).toBe(true);
    expect(sees(/5 000 F|Orange Money|Premier mois/)).toBe(false);
    await press('Inscrire mon spot');
    await wait();
    expect(sees('On commence par ton compte.')).toBe(true);
    expect(sees('Étape 1 sur 8')).toBe(true);
  });

  test('création : prénom, numéro ×2, code à 4 chiffres ×2 (refus des codes trop simples), puis étape 2', async () => {
    const creer = jest.spyOn(auth(), 'vendeurCreer');
    await start('/vendeur/compte', { session: null });
    await type('Ton prénom', 'Awa');
    await type('Ton numéro WhatsApp', '0612');
    await press('Créer mon compte');
    expect(sees('Entre un numéro à 10 chiffres qui commence par 0.')).toBe(true);
    await type('Ton numéro WhatsApp', PHONE);
    await type('Confirme ton numéro WhatsApp', PHONE);
    await type('Choisis ton code à 4 chiffres', '12');
    await press('Créer mon compte');
    expect(sees('Ton code doit avoir 4 chiffres.')).toBe(true);
    await type('Choisis ton code à 4 chiffres', '1234');
    await type('Confirme ton code', '1234');
    await press('Créer mon compte');
    await wait();
    expect(sees(/trop facile/)).toBe(true);
    expect(screen.getByLabelText('Choisis ton code à 4 chiffres').props.secureTextEntry).toBe(true);
    await type('Choisis ton code à 4 chiffres', '4827');
    await type('Confirme ton code', '4827');
    await press('Créer mon compte');
    await wait(100);
    expect(creer).toHaveBeenLastCalledWith(PHONE, 'Awa', '4827');
    expect(sees('Parle-nous de ton spot.')).toBe(true);
  });

  test('connexion : numéro + code ; un code faux est refusé', async () => {
    jest.spyOn(auth(), 'vendeurConnexion').mockResolvedValueOnce({ ok: false, message: 'Code incorrect. Encore 4 essais.' }).mockResolvedValueOnce({ ok: true });
    await start('/vendeur/compte?mode=connexion', { session: null });
    await type('Ton numéro WhatsApp', PHONE);
    await type('Ton code à 4 chiffres', '0001');
    await press('Me connecter');
    await wait();
    expect(sees('Code incorrect. Encore 4 essais.')).toBe(true);
    expect(screen.getByRole('button', { name: 'Code oublié ? J’ai un code de récupération' })).toBeTruthy();
    await type('Ton code à 4 chiffres', '4827');
    await press('Me connecter');
    await wait();
    expect(screen).toHavePathname('/vendeur/mon-spot');
  });

  test('connexion vendeur : un vrai écran de connexion, sans étapes, avec un onglet pour s’inscrire', async () => {
    await start('/vendeur/compte?mode=connexion', { session: null });
    expect(sees('Connexion vendeur')).toBe(true);
    expect(sees(/Étape \d sur/)).toBe(false);
    expect(screen.queryByLabelText('Ton prénom')).toBeNull();
    await press('Inscription', 'tab');
    expect(sees('Étape 1 sur 8')).toBe(true);
    expect(screen.getByLabelText('Ton prénom')).toBeTruthy();
  });

  test('connecté en client, sans code : il choisit son code avant d’inscrire son spot', async () => {
    const definir = jest.spyOn(auth(), 'definirCode').mockResolvedValueOnce({ ok: true });
    jest.spyOn(auth(), 'aUnCode').mockResolvedValue(false);
    await start('/vendeur/compte');
    expect(sees('Protège ton espace vendeur.')).toBe(true);
    await type('Choisis ton code à 4 chiffres', '4827');
    await type('Confirme ton code', '4827');
    await press('Valider mon code');
    await wait(100);
    expect(definir).toHaveBeenCalledWith('4827');
    expect(sees('Parle-nous de ton spot.')).toBe(true);
  });

  test('sans compte, un écran de saisie renvoie au compte vendeur', async () => {
    await start('/vendeur/prix', { session: null });
    expect(sees('On commence par ton compte.')).toBe(true);
  });

  test('parcours complet, une erreur à la fois, puis envoi unique', async () => {
    const spies = online();
    await start('/vendeur/spot');
    await press('Suivant');
    expect(sees('Écris le nom de ton spot.')).toBe(true);
    await type('Nom du spot', 'Chez Test');
    expect(sees('Écris le nom de ton spot.')).toBe(false);
    await press('Choisir la commune');
    await press('Yopougon');
    await type('Adresse', 'Rue des tests');
    await press('Suivant');
    await wait();

    expect(sees('Ton plat principal.')).toBe(true);
    expect(sees('Étape 3 sur 8')).toBe(true);
    await press('Suivant');
    expect(sees('Écris le nom de ton plat principal.')).toBe(true);
    await type('Nom du plat', 'Porc braisé');
    await press('Suivant');
    expect(sees(/Écris le prix de ton plat principal/)).toBe(true);
    await type('Prix du plat (en F)', '3500');
    await press('Suivant');
    await wait();

    expect(sees('Complète ton menu.')).toBe(true);
    await press('Passer');
    await wait();

    expect(sees('Quand es-tu ouvert ?')).toBe(true);
    expect(screen.getByRole('button', { name: 'Dimanche : Fermé' })).toBeTruthy();
    await press('Vendredi : 11 h – 1 h');
    await press('Fermeture : une heure plus tard');
    await press('Terminé');
    expect(screen.getByRole('button', { name: 'Vendredi : 11 h – 2 h' })).toBeTruthy();
    await press('Copier le lundi sur tous les jours');
    expect(screen.getByRole('button', { name: 'Dimanche : 11 h – 23 h' })).toBeTruthy();
    await press('Suivant');
    await wait();

    await press('Suivant');
    expect(sees('Choisis le type de ton spot.')).toBe(true);
    await press('Lounge & bar-grill');
    await press('Livraison');
    await press('Suivant');
    await wait();

    await press('2 000 – 5 000 F');
    await press('Suivant');
    await wait();

    expect(sees('Étape 8 sur 8')).toBe(true);
    await press('Envoyer mon spot');
    expect(sees('Déplace la carte pour placer ton spot.')).toBe(true);
    expect(spies.submitSpot).not.toHaveBeenCalled();

    Location.requestForegroundPermissionsAsync.mockResolvedValue({ granted: true });
    Location.getCurrentPositionAsync.mockResolvedValue({ coords: { latitude: 5.34, longitude: -4.07 } });
    await press('Utiliser ma position');
    await wait();
    await press('Envoyer mon spot');
    await wait(100);
    expect(spies.submitSpot).toHaveBeenCalledTimes(1);
    expect(spies.submitSpot.mock.calls[0][0]).toMatchObject({ name: 'Chez Test', commune: 'Yopougon', type: 'lounge', delivery: true, priceMin: '2000', dishName: 'Porc braisé', dishPrice: '3500', menu: [], position: { latitude: 5.34, longitude: -4.07 } });
    expect(await AsyncStorage.getItem('porchub.vendeur.v1')).toBeNull();
  });

  test('le reste du menu : facultatif, on ajoute, modifie et retire des lignes ; elles partent avec le spot', async () => {
    await start('/vendeur/menu-suite', { draft: COMPLETE });
    expect(sees('Étape 4 sur 8')).toBe(true);
    expect(screen.getByRole('button', { name: 'Passer' })).toBeTruthy();
    await press('Ajouter un accompagnement');
    await press('Ajouter');
    expect(sees('Écris le nom de l’accompagnement.')).toBe(true);
    await press('Choisir Alloco');
    await type('Prix (F)', '500');
    await press('Ajouter');
    await press('Ajouter une boisson');
    await type('Nom de la boisson', 'Bissap');
    await type('Prix (F)', '300');
    await press('Ajouter');
    await press('Ajouter un autre plat');
    await type('Nom du plat', 'Poulet braisé');
    await type('Prix (F)', '4000');
    await press('Ajouter');
    await press('Modifier Bissap');
    await press('Retirer cette ligne');
    expect(sees('Bissap')).toBe(false);
    expect(sees('Alloco')).toBe(true);
    expect(screen.queryByRole('button', { name: 'Passer' })).toBeNull();
    await press('Suivant');
    await wait();
    expect(sees('Quand es-tu ouvert ?')).toBe(true);
    const saved = JSON.parse((await AsyncStorage.getItem('porchub.vendeur.v1')) ?? '{}');
    expect(toPayload(parseDraft(saved.draft)).menu).toEqual([
      { name: 'Porc braisé', price: 3500 },
      { name: 'Alloco', price: 500, kind: 'accompagnement' },
      { name: 'Poulet braisé', price: 4000 },
    ]);
  });

  test('envoi refusé : le message s’affiche et la saisie est gardée', async () => {
    online({ submitSpot: async () => ({ ok: false, message: 'Pas de réponse du serveur.' }) });
    await start('/vendeur/position', { draft: COMPLETE });
    await press('Envoyer mon spot');
    await wait();
    expect(sees('Pas de réponse du serveur.')).toBe(true);
    expect(await AsyncStorage.getItem('porchub.vendeur.v1')).toContain('Chez Test');
  });

  test('numéro pas encore prouvé (ancien compte) : le serveur refuse, l’app explique, la saisie est gardée', async () => {
    online({ submitSpot: async () => ({ ok: false as const, message: dataMessage({ message: 'NUMERO_A_VERIFIER' }) }) });
    await start('/vendeur/position', { draft: COMPLETE });
    await press('Envoyer mon spot');
    await wait();
    expect(sees(/connecte-toi avec ton numéro WhatsApp/)).toBe(true);
    expect(await AsyncStorage.getItem('porchub.vendeur.v1')).toContain('Chez Test');
  });

  test('position hors d’Abidjan ou refusée : expliqué, rien n’est placé', async () => {
    await start('/vendeur/position', { draft: { ...COMPLETE, position: null } });
    Location.requestForegroundPermissionsAsync.mockResolvedValue({ granted: true });
    Location.getCurrentPositionAsync.mockResolvedValue({ coords: { latitude: 48.85, longitude: 2.35 } });
    await press('Utiliser ma position');
    await wait();
    expect(sees(/en dehors du grand Abidjan/)).toBe(true);
    Location.requestForegroundPermissionsAsync.mockResolvedValue({ granted: false });
    await press('Utiliser ma position');
    await wait();
    expect(sees(/Autorise la position/)).toBe(true);
    await press('Envoyer mon spot');
    expect(sees('Déplace la carte pour placer ton spot.')).toBe(true);
  });

  test('chercher un repère : on tape « mairie », on choisit, le spot est placé là, sans résultat c’est expliqué', async () => {
    const submit = jest.spyOn(server(), 'submitSpot').mockResolvedValue({ ok: true });
    await start('/vendeur/position', { draft: { ...COMPLETE, position: null } });
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false } as Response);
    await press('Utiliser ma position');
    await type('Chercher un repère', 'ma');
    await wait(600);
    expect(fetchSpy).not.toHaveBeenCalled(); // trop court
    await type('Chercher un repère', 'mairie');
    await wait(600);
    expect(sees(/Recherche impossible pour le moment/)).toBe(true);
    fetchSpy.mockResolvedValue({ ok: true, json: async () => ({ features: [] }) } as Response);
    await type('Chercher un repère', 'zzzzz');
    await wait(600);
    expect(sees(/Aucun repère trouvé/)).toBe(true);
    fetchSpy.mockResolvedValue({ ok: true, json: async () => ({ features: [{ geometry: { coordinates: [-4.01, 5.33] }, properties: { name: 'Mairie de Yopougon', district: 'Yopougon', city: 'Abidjan' } }] }) } as Response);
    await type('Chercher un repère', 'mairie');
    await wait(600);
    await press('Mairie de Yopougon, Yopougon, Abidjan');
    await press('Envoyer mon spot');
    await wait(100);
    expect(submit.mock.calls[0][0]).toMatchObject({ position: { latitude: 5.33, longitude: -4.01 } });
  });

  test('une étape sautée est signalée au moment de l’envoi', async () => {
    const spies = online();
    await start('/vendeur/position', { draft: { ...COMPLETE, priceMin: '' } });
    await press('Envoyer mon spot');
    expect(sees(/À corriger à l’étape « Tes prix »/)).toBe(true);
    expect(spies.submitSpot).not.toHaveBeenCalled();
  });

  test('le brouillon d’un autre compte n’est pas montré', async () => {
    await start('/vendeur/spot', { session: '0500000002', draft: COMPLETE });
    expect(screen.getByLabelText('Nom du spot').props.value).toBe('');
  });

  test.each([
    ['en attente', { published: false, refusal: '' }, 'En attente de vérification', 'Modifier'],
    ['refusé', { published: false, refusal: 'Adresse introuvable' }, 'Adresse introuvable', 'Corriger et renvoyer'],
    ['en ligne', { published: true, refusal: '' }, 'Ton spot est en ligne !', 'Voir ma fiche'],
  ])('suivi : spot %s', async (_, status, text, action) => {
    online({ mySpot: async () => ({ id: 'v-1', draft: COMPLETE, ...status }) });
    await start('/vendeur/mon-spot');
    expect(sees(text)).toBe(true);
    expect(screen.getByRole('button', { name: action })).toBeTruthy();
  });

  test('suivi : « Modifier » reprend les informations envoyées', async () => {
    online({ mySpot: async () => ({ id: 'v-1', draft: COMPLETE, published: false, refusal: '' }) });
    await start('/vendeur/mon-spot');
    await press('Modifier');
    await wait();
    expect(screen.getByLabelText('Nom du spot').props.value).toBe('Chez Test');
  });

  test('suivi : une panne n’est pas confondue avec « aucun spot »', async () => {
    online({ mySpot: async () => undefined });
    await start('/vendeur/mon-spot');
    expect(sees('Impossible de charger ton spot')).toBe(true);
    expect(sees('Pas encore de spot')).toBe(false);
  });

  test('mode test : rien n’est annoncé comme envoyé', async () => {
    await start('/vendeur/mon-spot');
    expect(sees(/le spot n’est envoyé nulle part/)).toBe(true);
  });
});

describe('un vrai spot tout neuf côté client', () => {
  const fresh = parseSpot({ id: 'v-1', name: 'Chez Neuf', type: 'lounge', commune: 'Cocody', address: 'Rue neuve', latitude: 5.36, longitude: -3.987, rating: 0, reviews: 0, price_min: 1000, price_max: 2000, dishes: [], menu: null, hours: SPOTS[0].hours, equipments: [], phone: null, is_test: false })!;

  test('la liste dit « Nouveau », jamais 0,0', async () => {
    online({ spots: async () => [fresh] });
    await start('/liste');
    expect(sees('Nouveau')).toBe(true);
    expect(sees('0,0')).toBe(false);
  });

  test('fiche et infos : ni média fictif, ni numéro inventé', async () => {
    online({ spots: async () => [fresh] });
    await start('/spot/v-1');
    expect(sees('Pas encore de photo ni de vidéo')).toBe(true);
    expect(sees('0,0')).toBe(false);
    expect(screen.queryByRole('button', { name: 'Afficher le média 2' })).toBeNull();
    expect(sees(/Pas encore de menu/)).toBe(true);
    await press('Appeler, itinéraire et infos');
    await wait();
    expect(sees('Pas de numéro')).toBe(true);
    await press('Appeler');
    expect(sees('Ce spot n’a pas encore donné de numéro.')).toBe(true);
  });
});

describe('plusieurs spots', () => {
  const SPOT = (patch: object) => ({ id: 'v-1', name: 'Chez Test', commune: 'Cocody', published: true, refusal: '', active: true, ...patch });

  test('toPayload n’ajoute « new » que pour un spot de plus', () => {
    expect(toPayload(COMPLETE)).not.toHaveProperty('new');
    expect(toPayload(COMPLETE, false)).not.toHaveProperty('new');
    expect(toPayload(COMPLETE, true)).toMatchObject({ new: true, name: 'Chez Test' });
  });

  test('un spot du serveur est relu sans rien inventer', () => {
    expect(parseSpotSummary({ id: 'v-1', name: 'A', commune: 'Cocody', published: true, active: true })).toEqual(SPOT({ name: 'A' }));
    expect(parseSpotSummary({ name: 'sans id' })).toBeNull();
    expect(parseSpotSummary({ id: 'v-2', name: 3, published: 'oui', active: 1 })).toEqual(SPOT({ id: 'v-2', name: '', commune: '', published: false, active: false }));
    expect([spotStatus({ published: true, refusal: '' }), spotStatus({ published: false, refusal: 'x' }), spotStatus({ published: false, refusal: '' })]).toEqual(['En ligne', 'À corriger', 'En vérification']);
    expect(MAX_SPOTS).toBe(5);
  });

  test('le brouillon retient s’il ajoute un spot, et rien d’abîmé ne passe', () => {
    expect(parseSaved(JSON.stringify({ owner: PHONE, draft: COMPLETE, adding: true })).adding).toBe(true);
    expect(parseSaved(JSON.stringify({ owner: PHONE, draft: COMPLETE })).adding).toBe(false);
    expect(parseSaved(JSON.stringify({ owner: PHONE, draft: COMPLETE, adding: 'oui' })).adding).toBe(false);
  });

  test('suivi : un seul spot propose d’en ajouter un autre, plusieurs montrent leur nombre', async () => {
    online({ mySpot: async () => ({ id: 'v-1', draft: COMPLETE, published: true, refusal: '' }), mySpots: async () => [SPOT({})] });
    await start('/vendeur/mon-spot');
    expect(screen.getByRole('button', { name: 'Ajouter un autre spot' })).toBeTruthy();
    jest.restoreAllMocks();
    online({ mySpot: async () => ({ id: 'v-1', draft: COMPLETE, published: true, refusal: '' }), mySpots: async () => [SPOT({}), SPOT({ id: 'v-2', name: 'Chez Awa', active: false })] });
    await start('/vendeur/mon-spot');
    expect(screen.getByRole('button', { name: 'Mes spots (2)' })).toBeTruthy();
  });

  test('Mes spots : liste, spot affiché, puis changement de spot', async () => {
    const spies = online({
      mySpots: async () => [SPOT({}), SPOT({ id: 'v-2', name: 'Chez Awa', commune: 'Marcory', active: false }), SPOT({ id: 'v-3', name: 'Le Coin', published: false, refusal: 'Adresse introuvable', active: false })],
    });
    await start('/vendeur/spots');
    expect(sees('Chez Test')).toBe(true);
    expect(sees('Marcory · En ligne')).toBe(true);
    expect(sees('Adresse introuvable')).toBe(true);
    expect(sees('Affiché')).toBe(true);
    await press(/Chez Awa, Marcory/);
    await wait();
    expect(spies.switchSpot).toHaveBeenCalledWith('v-2');
  });

  test('Mes spots : un changement refusé reste à l’écran avec son message', async () => {
    online({
      mySpots: async () => [SPOT({}), SPOT({ id: 'v-2', name: 'Chez Awa', active: false })],
      switchSpot: async () => ({ ok: false as const, message: 'Pas de réponse du serveur.' }),
    });
    await start('/vendeur/spots');
    await press(/Chez Awa/);
    await wait();
    expect(sees('Pas de réponse du serveur.')).toBe(true);
  });

  test('Mes spots : « Ajouter un spot » ouvre une saisie vide, marquée comme ajout', async () => {
    online({ mySpots: async () => [SPOT({})] });
    await start('/vendeur/spots', { draft: COMPLETE });
    await press('Ajouter un spot');
    await wait();
    expect(screen.getByLabelText('Nom du spot').props.value).toBe('');
    expect(JSON.parse((await AsyncStorage.getItem('porchub.vendeur.v1')) ?? '{}')).toMatchObject({ adding: true, draft: { name: '' } });
  });

  test('Mes spots : à 5 spots, plus d’ajout possible', async () => {
    online({ mySpots: async () => [1, 2, 3, 4, 5].map((n) => SPOT({ id: `v-${n}`, name: `Spot ${n}`, active: n === 1 })) });
    await start('/vendeur/spots');
    expect(sees('Spot 5')).toBe(true);
    expect(screen.queryByRole('button', { name: 'Ajouter un spot' })).toBeNull();
    expect(sees(/limite de 5 spots/)).toBe(true);
  });

  test('Mes spots : une panne n’est pas confondue avec « aucun spot »', async () => {
    online({ mySpots: async () => undefined });
    await start('/vendeur/spots');
    expect(sees(/Impossible de charger tes spots/)).toBe(true);
  });

  test('envoi d’un spot de plus : le serveur reçoit l’indication « ajout » ; « Modifier » ne la garde pas', async () => {
    const spies = online({ mySpot: async () => ({ id: 'v-1', draft: COMPLETE, published: false, refusal: '' }), mySpots: async () => [SPOT({ published: false })] });
    await start('/vendeur/position', { draft: COMPLETE, adding: true });
    await press('Envoyer mon spot');
    await wait(100);
    expect(spies.submitSpot).toHaveBeenCalledTimes(1);
    expect(spies.submitSpot.mock.calls[0]).toEqual([expect.objectContaining({ name: 'Chez Test' }), true]);
    jest.restoreAllMocks();
    // Un ajout abandonné ne doit pas transformer une correction en nouveau spot.
    const again = online({ mySpot: async () => ({ id: 'v-1', draft: COMPLETE, published: false, refusal: '' }), mySpots: async () => [SPOT({ published: false })] });
    await start('/vendeur/mon-spot', { draft: { ...COMPLETE, name: 'Brouillon' }, adding: true });
    await press('Modifier');
    await wait();
    expect(JSON.parse((await AsyncStorage.getItem('porchub.vendeur.v1')) ?? '{}')).toMatchObject({ adding: false, draft: { name: 'Chez Test' } });
    expect(again.submitSpot).not.toHaveBeenCalled();
  });
});
