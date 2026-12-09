import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Linking, Share } from 'react-native';

jest.mock('expo-location', () => ({ requestForegroundPermissionsAsync: jest.fn(), getCurrentPositionAsync: jest.fn(), Accuracy: { Balanced: 3 } }));

const mockAnimate = (global as any).mockAnimate as jest.Mock;
const permission = Location.requestForegroundPermissionsAsync as jest.Mock;
const locate = Location.getCurrentPositionAsync as jest.Mock;
let openURL: jest.SpyInstance;

const press = async (name: string | RegExp, role = 'button') => {
  const target = await screen.findByRole(role as 'button', { name });
  await fireEvent.press(target);
};
const start = async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-11-26T19:00:00Z')); // jeudi soir à Abidjan
  await renderRouter('src/app', { initialUrl: '/accueil' });
  await screen.findByRole('button', { name: 'Rechercher' });
};

beforeEach(async () => {
  await AsyncStorage.clear();
  mockAnimate.mockClear();
  permission.mockReset().mockResolvedValue({ status: 'granted' });
  locate.mockReset().mockResolvedValue({ coords: { latitude: 5.303, longitude: -3.983 } });
  openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
});

test('05 : le spot le plus proche de la commune est proposé', async () => {
  await start();
  // La carte du spot arrive en fondu par le moteur natif, que l'arbre de test ne suit pas : on vérifie qu'elle est là.
  expect(screen.getByRole('button', { name: 'Voir Chez Tantie Awa' })).toBeOnTheScreen();
});

test('05 : la carte se centre sur la commune enregistrée', async () => {
  await AsyncStorage.setItem('porchub.preferences.v1', '{"commune":"Marcory","communeChosen":true,"onboarded":true}');
  await start();
  expect(screen.getByRole('button', { name: 'Voir Nanan Lounge' })).toBeTruthy();
});

test('05 : les filtres changent les marqueurs et se retirent', async () => {
  await start();
  expect(screen.getByRole('button', { name: 'Boucherie de la Riviera, fermé' })).toBeTruthy();
  await press('Ouvert maintenant');
  expect(screen.queryByRole('button', { name: 'Boucherie de la Riviera, fermé' })).toBeNull();
  await press('Ouvert maintenant');
  expect(screen.getByRole('button', { name: 'Boucherie de la Riviera, fermé' })).toBeTruthy();
});

test('05 : des filtres sans résultat proposent de les effacer', async () => {
  await start();
  // Le soir, aucun braisé n’est fermé : on avance au dimanche à 3 h, où tout est fermé.
  await act(async () => { jest.setSystemTime(new Date('2026-11-29T03:00:00Z')); jest.advanceTimersByTime(60_000); });
  await press('Ouvert maintenant');
  expect(screen.getByText('Aucun spot avec ces filtres.')).toBeTruthy();
  await press('Effacer les filtres');
  expect(screen.queryByText('Aucun spot avec ces filtres.')).toBeNull();
});

test('05 : zoom arrière jusqu’aux groupes, puis toucher un groupe rapproche', async () => {
  await start();
  await press('Zoom arrière');
  await press('Zoom arrière');
  const groups = screen.getAllByRole('button', { name: /spots regroupés/ });
  mockAnimate.mockClear();
  await fireEvent.press(groups[0]);
  expect(mockAnimate).toHaveBeenCalledTimes(1);
  expect(mockAnimate.mock.calls[0][0].latitudeDelta).toBeLessThan(0.28);
});

test('05b : la légende s’ouvre, se ferme, et ne parle plus d’abonnement', async () => {
  await start();
  await press('Légende');
  expect(screen.getByText('Légende de la carte')).toBeTruthy();
  expect(screen.queryByText(/abonné/i)).toBeNull();
  await press('Fermer');
  expect(screen.queryByText('Légende de la carte')).toBeNull();
});

test('06 : la fiche s’ouvre depuis un marqueur avec le bon spot', async () => {
  await start();
  await press('La Case du Four, ouvert');
  expect(screen.getByRole('header', { name: 'La Case du Four' })).toBeTruthy();
  await press('Fermer en touchant la carte');
  // La feuille redescend avant de disparaître.
  await waitFor(() => expect(screen.queryByText('Voir la fiche complète')).toBeNull());
});

test('06 : sans numéro, rien n’est appelé et un message l’explique', async () => {
  await start();
  await press('Voir Chez Tantie Awa');
  expect(screen.getByText(/Ouvert jusqu'à 23 h/)).toBeTruthy();
  for (const name of ['Appeler', 'WhatsApp']) {
    await press(name);
    expect(screen.getByText('Spot de test : aucun numéro pour le moment.')).toBeTruthy();
  }
  expect(openURL).not.toHaveBeenCalled();
  await act(async () => { jest.advanceTimersByTime(4000); });
  expect(screen.queryByText('Spot de test : aucun numéro pour le moment.')).toBeNull();
});

test('06 : l’itinéraire ouvre la bonne destination', async () => {
  await start();
  await press('Voir Chez Tantie Awa');
  await press('Itinéraire');
  expect(openURL).toHaveBeenCalledWith('https://www.google.com/maps/dir/?api=1&destination=5.3658,-3.987');
});

test.each([
  ['Onglet Favoris', '/favoris'],
  ['Onglet Profil', '/profil'],
])('« %s » ouvre l’onglet, avec retour à la carte', async (name, path) => {
  await start();
  await press(name, 'tab');
  expect(screen).toHavePathname(path);
  await press('Onglet Carte', 'tab');
  expect(screen).toHavePathname('/accueil');
});

test('06 : le cœur propose les listes sans quitter la fiche', async () => {
  await start();
  await press('Voir Chez Tantie Awa');
  await press('Ajouter aux favoris');
  expect(screen).toHavePathname('/accueil');
  await press('À tester', 'checkbox');
  expect(screen.getByRole('checkbox', { name: 'À tester' })).toBeChecked();
  await press('Terminé');
  expect(screen.getByText('Voir la fiche complète')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Modifier les favoris' })).toBeTruthy();
});

test('06 → 07 : « Voir la fiche complète » ouvre le bon spot, et on en revient', async () => {
  await start();
  await press('La Case du Four, ouvert');
  await press('Voir la fiche complète');
  expect(screen).toHavePathname('/spot/case-du-four');
  expect(screen.getByRole('header', { name: 'La Case du Four' })).toBeTruthy();
  await press('Retour');
  expect(screen).toHavePathname('/accueil');
  expect(screen.queryByText('Voir la fiche complète')).toBeNull();
});

test('07 : « Partager ce spot » ouvre le menu de partage avec le nom et le lien', async () => {
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
  await start();
  await press('La Case du Four, ouvert');
  await press('Voir la fiche complète');
  await press('Partager ce spot');
  expect(share).toHaveBeenCalledWith({ message: expect.stringContaining('La Case du Four') });
  expect(share.mock.calls[0][0].message).toContain('https://porchub.kamfal.workers.dev');
  share.mockRestore();
});

test('« Autour de moi » : centre la carte sur la position', async () => {
  await start();
  mockAnimate.mockClear();
  await press('Autour de moi');
  await waitFor(() => expect(mockAnimate).toHaveBeenCalledWith(expect.objectContaining({ latitude: 5.303 }), 350));
  expect(screen.getByRole('button', { name: 'Voir Nanan Lounge' })).toBeTruthy();
});

test('« Autour de moi » : un refus ouvre l’écran 23', async () => {
  await start();
  permission.mockResolvedValueOnce({ status: 'denied' });
  await press('Autour de moi');
  expect(screen).toHavePathname('/localisation-refusee');
  expect(locate).not.toHaveBeenCalled();
  await press('Retour');
  expect(screen).toHavePathname('/accueil');
});

test('« Autour de moi » : une panne affiche un message', async () => {
  await start();
  locate.mockRejectedValueOnce(new Error('gps'));
  await press('Autour de moi');
  expect(screen.getByText('Position introuvable pour le moment.')).toBeTruthy();
});
