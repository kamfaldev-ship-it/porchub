import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { SPOTS } from '@/data/spots';
import { COMMUNES } from '@/state/preferences';

jest.mock('expo-location', () => ({ requestForegroundPermissionsAsync: jest.fn(), getCurrentPositionAsync: jest.fn(), Accuracy: { Balanced: 3 } }));
jest.mock('@react-native-community/slider', () => {
  const { View } = require('react-native');
  return { __esModule: true, default: (props: object) => <View testID="curseur" {...props} /> };
});

const press = async (name: string | RegExp, role = 'button') => {
  await fireEvent.press(await screen.findByRole(role as 'button', { name }));
};
const start = async (url = '/liste') => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-11-26T19:00:00Z'));
  await renderRouter('src/app', { initialUrl: url });
};
const field = () => screen.getByLabelText('Recherche');
const type = async (text: string) => { await fireEvent.changeText(field(), text); };
const submit = async () => { await fireEvent(field(), 'submitEditing'); };
const firstCard = () => screen.getAllByRole('button', { name: /^Voir (?!tous)/ })[0].props.accessibilityLabel;

beforeEach(async () => { await AsyncStorage.clear(); });

test('09 : compte, tri par distance puis par note', async () => {
  await start();
  expect(screen.getByText(`${SPOTS.length} spots · Cocody`)).toBeTruthy();
  expect(firstCard()).toBe('Voir Chez Tantie Awa');
  await press("Ouverts d'abord");
  await press('Note');
  expect(firstCard()).toBe('Voir Chez Tantie Awa');
  expect(screen.getByRole('button', { name: 'Note' })).toBeSelected();
  expect(screen.getByRole('button', { name: 'Distance' })).not.toBeSelected();
});

test('09 : toucher une carte ouvre sa fiche, qui se ferme', async () => {
  await start();
  await press('Voir Chez Tantie Awa');
  expect(screen.getByRole('header', { name: 'Chez Tantie Awa' })).toBeTruthy();
  await press('Fermer');
  expect(screen.queryByText('Voir la fiche complète')).toBeNull();
});

test('09 : passer de la liste à la carte et inversement, plusieurs fois', async () => {
  await start();
  for (let i = 0; i < 3; i++) {
    await press('Carte');
    expect(screen).toHavePathname('/accueil');
    await press('Onglet Liste', 'tab');
    expect(screen).toHavePathname('/liste');
  }
  await press('Onglet Carte', 'tab');
  await press('Liste');
  expect(screen).toHavePathname('/liste');
});

test('10 : les filtres ne s’appliquent qu’avec « Voir … », et la pastille le signale', async () => {
  await start();
  expect(screen.queryByTestId('filtres-actifs')).toBeNull();
  await press('Filtres');
  await press('Lounge & bar-grill');
  await press('Cocody');
  expect(screen.getByRole('button', { name: 'Voir 1 spot' })).toBeTruthy();
  await press('Fermer');
  expect(screen.getByText(`${SPOTS.length} spots · Cocody`)).toBeTruthy();

  await press('Filtres');
  expect(screen.getByRole('button', { name: 'Lounge & bar-grill' })).not.toBeSelected();
  await press('Lounge & bar-grill');
  await press('Cocody');
  await press('Voir 1 spot');
  expect(screen).toHavePathname('/liste');
  expect(screen.getByText('1 spot · Cocody')).toBeTruthy();
  expect(screen.getByTestId('filtres-actifs')).toBeTruthy();
});

test('10 : distance, interrupteurs, communes dépliées et réinitialisation', async () => {
  await start();
  await press('Filtres');
  await fireEvent(screen.getByTestId('curseur'), 'valueChange', 0);
  expect(screen.getByText('Moins de 500 m')).toBeTruthy();
  await fireEvent(screen.getByTestId('curseur'), 'valueChange', 6);
  expect(screen.getByText('Toutes distances')).toBeTruthy();
  await fireEvent(screen.getByRole('switch', { name: 'Ouvert maintenant' }), 'valueChange', true);
  await fireEvent(screen.getByRole('switch', { name: 'Ferme tard' }), 'valueChange', true);
  // Cinq communes sont montrées d'abord ; les 8 autres (sur les 13 d'Abidjan) se déplient.
  await press(`+ ${COMMUNES.length - 5} autres`);
  await press('Attécoubé');
  await press('Songon');
  await press('Réinitialiser');
  expect(screen.getByRole('button', { name: `Voir ${SPOTS.length} spots` })).toBeTruthy();
});

test('10 : une combinaison sans résultat désactive le bouton', async () => {
  await start();
  await press('Filtres');
  await press('Climatisé');
  await press('Terrasse');
  expect(screen.getByRole('button', { name: 'Aucun spot' })).toBeDisabled();
});

test('un filtre rapide de la carte se retrouve dans la liste et les filtres', async () => {
  await start('/accueil');
  await press('Livraison');
  await press('Onglet Liste', 'tab');
  const n = SPOTS.filter((s) => s.delivery).length;
  expect(screen.getByText(`${n} spots · Cocody`)).toBeTruthy();
  await press('Filtres (actifs)');
  expect(screen.getByRole('button', { name: 'Livraison' })).toBeSelected();
});

test('11 → 12 : rechercher, garder l’historique, le rejouer et l’effacer', async () => {
  await start('/accueil');
  await press('Rechercher');
  expect(screen.queryByText('Récentes')).toBeNull();
  await type('   ');
  await submit();
  expect(screen).toHavePathname('/recherche');
  await type('braisé');
  await submit();
  expect(screen).toHavePathname('/recherche/resultats');
  expect(screen.getByRole('button', { name: /^Porc braisé, \d+ spots · à partir de 1 800 F$/ })).toBeTruthy();
  await press('Retour');
  expect(screen).toHavePathname('/recherche');
  expect(screen.getByRole('button', { name: 'Rechercher à nouveau braisé' })).toBeTruthy();
  expect(JSON.parse((await AsyncStorage.getItem('porchub.recherches.v1'))!)).toEqual(['braisé']);
  await press('Effacer l’historique');
  expect(screen.queryByText('Récentes')).toBeNull();
  expect(await AsyncStorage.getItem('porchub.recherches.v1')).toBeNull();
});

test('11 : l’historique est limité à 5, sans doublon', async () => {
  await start('/recherche');
  for (const q of ['a', 'b', 'c', 'd', 'e', 'f', 'D']) {
    await type(q);
    await submit();
    await press('Retour');
  }
  expect(JSON.parse((await AsyncStorage.getItem('porchub.recherches.v1'))!)).toEqual(['D', 'f', 'e', 'c', 'b']);
});

test('12 : onglets de résultats, et un plat ouvre la liste filtrée', async () => {
  await start('/recherche');
  await press('Choukouya');
  expect(screen.getByRole('button', { name: 'Voir Le Lounge d’Angré' })).toBeTruthy();
  await press('Plats');
  expect(screen.queryByRole('button', { name: 'Voir Le Lounge d’Angré' })).toBeNull();
  await press(/^Choukouya, /);
  expect(screen).toHavePathname('/liste');
  const n = SPOTS.filter((s) => s.dishes.some((d) => d.name === 'Choukouya')).length;
  expect(screen.getByText(`${n} spots · Cocody`)).toBeTruthy();
});

test('12 : une commune ouvre la liste de cette commune', async () => {
  await start('/recherche');
  await press('Marcory');
  await press('Communes');
  await press(/^Marcory, /);
  expect(screen.getByText('1 spot · Marcory')).toBeTruthy();
});

test('20 : aucun résultat, puis retour à tous les spots', async () => {
  await start('/recherche');
  await type('maquis rose');
  await submit();
  expect(screen.getByText('Rien trouvé pour « maquis rose »')).toBeTruthy();
  await press('Voir tous les spots');
  expect(screen).toHavePathname('/liste');
  expect(screen.getByText(`${SPOTS.length} spots · Cocody`)).toBeTruthy();
});

test('12 : la croix revient à la recherche', async () => {
  await start('/recherche');
  await press('Brochettes');
  await press('Effacer la recherche');
  expect(screen).toHavePathname('/recherche');
  await act(async () => {});
});
