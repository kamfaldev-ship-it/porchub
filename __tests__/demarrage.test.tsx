import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { parsePreferences } from '@/state/preferences';

jest.mock('expo-location', () => ({ requestForegroundPermissionsAsync: jest.fn() }));

const ask = Location.requestForegroundPermissionsAsync as jest.Mock;
const start = async () => { await renderRouter('src/app', { initialUrl: '/' }); };
const tap = async (name: string) => {
  const target = await screen.findByRole('button', { name });
  await fireEvent.press(target);
};

beforeEach(async () => {
  await AsyncStorage.clear();
  ask.mockReset().mockResolvedValue({ status: 'granted' });
});

test('parcours complet : splash → valeur → localisation → commune → accueil, et le choix est gardé', async () => {
  await start();
  await tap('Commencer');
  expect(screen).toHavePathname('/onboarding/valeur');
  await tap('Suivant');
  await tap('Activer ma position');
  expect(ask).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(screen).toHavePathname('/onboarding/commune'));
  await tap('Marcory');
  expect(screen.getByRole('button', { name: 'Marcory' })).toBeSelected();
  expect(screen.getByRole('button', { name: 'Cocody' })).not.toBeSelected();
  await tap("C'est parti");
  expect(screen).toHavePathname('/accueil');
  expect(JSON.parse((await AsyncStorage.getItem('porchub.preferences.v1'))!)).toEqual({ commune: 'Marcory', onboarded: true });
});

test('« Plus tard » ne demande pas la position', async () => {
  await start();
  await tap('Commencer');
  await tap('Suivant');
  await tap('Plus tard');
  expect(ask).not.toHaveBeenCalled();
  expect(screen).toHavePathname('/onboarding/commune');
});

test('une erreur de localisation ne bloque pas le parcours', async () => {
  ask.mockRejectedValue(new Error('indisponible'));
  await start();
  await tap('Commencer');
  await tap('Suivant');
  await tap('Activer ma position');
  await waitFor(() => expect(screen).toHavePathname('/onboarding/commune'));
});

test('les boutons Retour reviennent à l’écran précédent', async () => {
  await start();
  await tap('Commencer');
  await tap('Suivant');
  await tap('Plus tard');
  await tap('Retour');
  expect(screen).toHavePathname('/onboarding/localisation');
  await tap('Retour');
  expect(screen).toHavePathname('/onboarding/valeur');
});

test('« Passer » mène à l’accueil, puis le splash saute l’introduction', async () => {
  await start();
  await tap('Commencer');
  await tap('Passer');
  expect(screen).toHavePathname('/accueil');
  await screen.unmount();
  await start();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Commencer' })).toBeEnabled());
  await tap('Commencer');
  expect(screen).toHavePathname('/accueil');
});

test('des préférences abîmées reviennent aux valeurs par défaut', () => {
  const defaults = { commune: 'Cocody', onboarded: false };
  expect(parsePreferences('{oups')).toEqual(defaults);
  expect(parsePreferences('{"commune":"Paris","onboarded":"oui"}')).toEqual(defaults);
  expect(parsePreferences(null)).toEqual(defaults);
});
