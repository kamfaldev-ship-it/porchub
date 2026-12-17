import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Linking } from 'react-native';
import { ago, filterReviews, menuOf, ratingShares, reviewsOf, weekHours } from '@/data/details';
import { SPOTS } from '@/data/spots';

jest.mock('expo-location', () => ({ requestForegroundPermissionsAsync: jest.fn(), getCurrentPositionAsync: jest.fn(), Accuracy: { Balanced: 3 } }));

const awa = SPOTS[0];
const jeudi = new Date('2026-11-26T19:00:00Z');
let openURL: jest.SpyInstance;
const press = async (name: string | RegExp) => { await fireEvent.press(await screen.findByRole('button', { name })); };
const start = async (url: string) => {
  jest.useFakeTimers();
  jest.setSystemTime(jeudi);
  await renderRouter('src/app', { initialUrl: url });
};
beforeEach(() => { openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never); openURL.mockClear(); });

test('semaine : du lundi au dimanche, après minuit, jour fermé, aujourd’hui', () => {
  const week = weekHours(awa, jeudi);
  expect(week.map((d) => d.day)).toEqual(['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche']);
  expect(week.filter((d) => d.today).map((d) => d.day)).toEqual(['Jeudi']);
  expect(week[4].label).toBe('11 h – 1 h');
  expect(week[6]).toMatchObject({ label: 'Fermé', closed: true });
  expect(weekHours(SPOTS[1], jeudi)[0].label).toBe('10 h – minuit');
});

test('notes : chaque répartition fait 100 % et correspond à la moyenne', () => {
  for (const s of SPOTS) {
    const shares = ratingShares(s);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(100);
    const mean = shares.reduce((t, share, i) => t + share * (5 - i), 0) / 100;
    expect(Math.abs(mean - s.rating)).toBeLessThanOrEqual(0.1);
    expect(menuOf(s).length).toBeGreaterThan(0);
  }
});

test('avis : filtres, sans modifier la liste d’origine', () => {
  const all = reviewsOf(awa);
  const ids = all.map((r) => r.id);
  expect(filterReviews(all, 'Avec photo').every((r) => r.photo)).toBe(true);
  expect(filterReviews(all, '5 étoiles').every((r) => r.stars === 5)).toBe(true);
  expect(filterReviews(all, 'Récents')[0].id).toBe('aya');
  expect(all.map((r) => r.id)).toEqual(ids);
  expect([0, 1, 2, 7, 21].map(ago)).toEqual(["aujourd'hui", 'hier', 'il y a 2 jours', 'il y a 1 semaine', 'il y a 3 semaines']);
});

test('07 : galerie, compteur, et plus de badge « Partenaire »', async () => {
  await start('/spot/tantie-awa');
  expect(screen.getByText('1 / 6')).toBeTruthy();
  await press('Afficher le média 4');
  expect(screen.getByText('4 / 6')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Afficher le média 4' })).toBeSelected();
  expect(screen.queryByText(/partenaire/i)).toBeNull();
});

test('07 : filtres d’avis et vote « Utile » réversible', async () => {
  await start('/spot/tantie-awa');
  await press('Avec photo');
  expect(screen.getByText('Yao S.')).toBeTruthy();
  expect(screen.queryByText('Aya K.')).toBeNull();
  await press('Tous');
  await press('Utile (12), avis de Aya K.');
  expect(screen.getByRole('button', { name: 'Utile (13), avis de Aya K.' })).toBeSelected();
  await press('Utile (13), avis de Aya K.');
  expect(screen.getByRole('button', { name: 'Utile (12), avis de Aya K.' })).toBeTruthy();
});

test('07 : un spot sans avis détaillé le dit', async () => {
  await start('/spot/grill-atchan');
  expect(screen.getByText('Pas encore d’avis écrit. Sois la première personne !')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Avec photo' })).toBeNull();
});

test('07 → 08 et retour', async () => {
  await start('/spot/tantie-awa');
  // Le menu et les horaires sont sur la fiche, sans rien toucher.
  expect(screen.getByText("Jeudi · aujourd'hui")).toBeTruthy();
  expect(screen.getByText('Porc braisé, grande portion')).toBeTruthy();
  await press('Appeler, itinéraire et infos');
  expect(screen).toHavePathname('/spot/tantie-awa/infos');
  expect(screen.getByText('Signaler un problème')).toBeTruthy();
  await press('Retour');
  expect(screen).toHavePathname('/spot/tantie-awa');
});

test('08 : le menu complet montre les rubriques et les précisions ; un ancien menu reste une seule liste', async () => {
  const awa = SPOTS.find((x) => x.id === 'tantie-awa')!;
  const before = awa.menu;
  try {
    awa.menu = [
      { name: 'Porc rôti', price: 4000, note: 'Servi avec alloco ou frites' }, { name: 'Alloco', price: 1000, kind: 'accompagnement' },
      { name: 'Vody', price: 500, kind: 'boisson', note: '33 cl' },
    ];
    await start('/spot/tantie-awa');
    for (const title of ['Plats', 'Accompagnements', 'Boissons']) expect(screen.getByRole('header', { name: title })).toBeTruthy();
    expect(screen.getByText('Servi avec alloco ou frites')).toBeTruthy();
    expect(screen.getByText('33 cl')).toBeTruthy();
    expect(screen.queryByRole('header', { name: 'Desserts' })).toBeNull();
    awa.menu = [{ name: 'Porc rôti', price: 4000 }, { name: 'Alloco', price: 1000 }];
    await start('/spot/tantie-awa');
    expect(screen.queryByRole('header', { name: 'Plats' })).toBeNull();
    expect(screen.getByText('Alloco')).toBeTruthy();
  } finally {
    awa.menu = before;
  }
});

test('07 : l’essentiel est visible tout de suite : prix, prix moyen, plat phare, menu et horaires', async () => {
  const awa = SPOTS.find((x) => x.id === 'tantie-awa')!;
  const before = { menu: awa.menu, dishes: awa.dishes, delivery: awa.delivery, takeaway: awa.takeaway };
  try {
    awa.dishes = [{ name: 'Porc rôti', price: 4000 }, { name: 'Alloco', price: 1000 }];
    awa.menu = [
      { name: 'Porc rôti', price: 4000, note: 'Servi avec alloco ou frites' }, { name: 'Côtes grillées', price: 3000 },
      { name: 'Alloco', price: 1000, kind: 'accompagnement' }, { name: 'Vody', price: 500, kind: 'boisson', note: '33 cl' },
    ];
    awa.delivery = true; awa.takeaway = true;
    await start('/spot/tantie-awa');
    // Tout cela est là sans toucher un seul bouton.
    expect(screen.getByLabelText('Plat phare : Porc rôti, 4000 francs')).toBeTruthy();
    expect(screen.getByLabelText('Prix moyen d’un plat : environ 3500 francs')).toBeTruthy();
    expect(screen.getByLabelText(/^Prix de \d+ à \d+ francs$/)).toBeTruthy();
    for (const word of ['Livraison', 'À emporter', 'Servi avec alloco ou frites', '33 cl']) expect(screen.getAllByText(word).length).toBeGreaterThan(0);
    for (const title of ['Menu et prix', 'Horaires']) expect(screen.getByRole('header', { name: title })).toBeTruthy();
    // L'essentiel passe avant les avis.
    const order = ['L’essentiel', 'Menu et prix', 'Horaires', 'Note des clients', 'Avis'].map((t) => JSON.stringify(screen.toJSON()).indexOf(`"${t}"`));
    expect(order.every((n) => n >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  } finally {
    Object.assign(awa, before);
  }
});

test('08 : pas d’appel sans numéro, mais l’itinéraire fonctionne', async () => {
  await start('/spot/tantie-awa/infos');
  for (const name of ['Appeler', 'WhatsApp']) {
    await press(name);
    expect(screen.getByText('Spot de test : aucun numéro pour le moment.')).toBeTruthy();
  }
  expect(openURL).not.toHaveBeenCalled();
  await press('Y aller');
  expect(openURL).toHaveBeenCalledWith('https://www.google.com/maps/dir/?api=1&destination=5.3658,-3.987');
});

test('08 : signalement : motif obligatoire, annulation, et message honnête', async () => {
  await start('/spot/tantie-awa/infos');
  await press('Signaler un problème');
  expect(screen.getByRole('button', { name: 'Envoyer le signalement' })).toBeDisabled();
  await press('Adresse fausse');
  await press('Fermer');
  await press('Signaler un problème');
  expect(screen.getByRole('button', { name: 'Envoyer le signalement' })).toBeDisabled();
  await press('Autre problème');
  await press('Envoyer le signalement');
  expect(screen.getByText(/n’a pas été envoyé/)).toBeTruthy();
  await press('Compris');
  expect(screen.queryByText('Mode test')).toBeNull();
});

test.each(['/spot/inconnu', '/spot/inconnu/infos'])('%s : spot introuvable, avec sortie', async (url) => {
  await start(url);
  expect(screen.getByRole('header', { name: 'Spot introuvable' })).toBeTruthy();
  await press('Retour à la carte');
  expect(screen).toHavePathname('/accueil');
});
