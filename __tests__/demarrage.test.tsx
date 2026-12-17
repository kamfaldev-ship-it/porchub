import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { parsePreferences } from '@/state/preferences';

jest.mock('expo-location', () => ({ requestForegroundPermissionsAsync: jest.fn() }));

const ask = Location.requestForegroundPermissionsAsync as jest.Mock;
const alerts = (global as any).mockAlerts;
const alertSettings = async () => {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith('porchub.alertes.v1.'));
  return keys.length ? JSON.parse((await AsyncStorage.getItem(keys[0]))!) : null;
};
const start = async () => { await renderRouter('src/app', { initialUrl: '/' }); };
const tap = async (name: string) => {
  const target = await screen.findByRole('button', { name });
  await fireEvent.press(target);
};

beforeEach(async () => {
  await AsyncStorage.clear();
  ask.mockReset().mockResolvedValue({ status: 'granted' });
  Object.assign(alerts, { permission: { granted: false }, answer: { granted: true }, shown: [], channels: [], last: null });
});

test('parcours complet : splash → valeur → localisation → notifications → commune → accueil, et les choix sont gardés', async () => {
  await start();
  await tap('Commencer');
  expect(screen).toHavePathname('/onboarding/valeur');
  await tap('Suivant');
  await tap('Activer ma position');
  expect(ask).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(screen).toHavePathname('/onboarding/notifications'));
  await tap('Activer les notifications');
  await waitFor(() => expect(screen).toHavePathname('/onboarding/commune'));
  // L'autorisation du téléphone est demandée tout de suite, et les alertes sont allumées.
  expect(alerts.permission).toEqual({ granted: true });
  expect(alerts.shown.map((c: any) => c.title)).toEqual(['Alertes activées']);
  expect(await alertSettings()).toMatchObject({ on: true });
  // La commune est obligatoire : rien n'est présélectionné et « C'est parti » reste bloqué.
  expect(screen.getByRole('button', { name: 'Cocody' })).not.toBeSelected();
  expect(screen.getByRole('button', { name: "C'est parti" })).toBeDisabled();
  await tap("C'est parti");
  expect(screen).toHavePathname('/onboarding/commune');
  expect(screen.getByText('Choisis ta commune pour continuer.')).toBeTruthy();
  await tap('Marcory');
  expect(screen.getByRole('button', { name: 'Marcory' })).toBeSelected();
  expect(screen.getByRole('button', { name: 'Cocody' })).not.toBeSelected();
  await tap("C'est parti");
  expect(screen).toHavePathname('/accueil');
  expect(JSON.parse((await AsyncStorage.getItem('porchub.preferences.v1'))!)).toEqual({ commune: 'Marcory', communeChosen: true, onboarded: true });
});

test('« Plus tard » ne demande pas la position', async () => {
  await start();
  await tap('Commencer');
  await tap('Suivant');
  await tap('Plus tard');
  expect(ask).not.toHaveBeenCalled();
  expect(screen).toHavePathname('/onboarding/notifications');
});

test('« Pas maintenant » ne demande pas l’autorisation des notifications', async () => {
  await start();
  await tap('Commencer');
  await tap('Suivant');
  await tap('Plus tard');
  await tap('Pas maintenant');
  expect(screen).toHavePathname('/onboarding/commune');
  expect(alerts.permission).toEqual({ granted: false });
  expect(alerts.shown).toEqual([]);
  expect(await alertSettings()).toBeNull();
});

test('notifications refusées par le téléphone : le parcours continue', async () => {
  alerts.answer = { granted: false };
  await start();
  await tap('Commencer');
  await tap('Suivant');
  await tap('Plus tard');
  await tap('Activer les notifications');
  await waitFor(() => expect(screen).toHavePathname('/onboarding/commune'));
  expect(alerts.shown).toEqual([]);
});

test('téléphone qui autorise déjà les notifications : allumées d’office, l’étape les annonce sans rien redemander', async () => {
  alerts.permission = { granted: true };
  await start();
  await tap('Commencer');
  await tap('Suivant');
  await tap('Plus tard');
  await waitFor(() => expect(screen).toHavePathname('/onboarding/notifications'));
  expect(screen.getByText(/déjà activées sur ce téléphone/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Activer les notifications' })).toBeNull();
  await tap('Continuer');
  await waitFor(() => expect(screen).toHavePathname('/onboarding/commune'));
  expect(await alertSettings()).toMatchObject({ on: true });
  // Allumées sans bruit : pas d'alerte « Alertes activées ».
  expect(alerts.shown).toEqual([]);
});

test('une erreur de localisation ne bloque pas le parcours', async () => {
  ask.mockRejectedValue(new Error('indisponible'));
  await start();
  await tap('Commencer');
  await tap('Suivant');
  await tap('Activer ma position');
  await waitFor(() => expect(screen).toHavePathname('/onboarding/notifications'));
});

test('les boutons Retour reviennent à l’écran précédent', async () => {
  await start();
  await tap('Commencer');
  await tap('Suivant');
  await tap('Plus tard');
  await tap('Pas maintenant');
  await tap('Retour');
  expect(screen).toHavePathname('/onboarding/notifications');
  await tap('Retour');
  expect(screen).toHavePathname('/onboarding/localisation');
  await tap('Retour');
  expect(screen).toHavePathname('/onboarding/valeur');
});

test('« Passer » saute la position mais pas les notifications ni la commune ; ensuite le relancement entre directement dans l’app', async () => {
  await start();
  await tap('Commencer');
  await tap('Passer');
  expect(screen).toHavePathname('/onboarding/notifications');
  await tap('Pas maintenant');
  expect(screen).toHavePathname('/onboarding/commune');
  await tap('Yopougon');
  await tap("C'est parti");
  expect(screen).toHavePathname('/accueil');
  await screen.unmount();
  await start();
  // Compte déjà là et présentation vue : on entre directement, sans repasser par « Commencer ».
  await waitFor(() => expect(screen).toHavePathname('/accueil'));
});

test('des préférences abîmées reviennent aux valeurs par défaut', () => {
  const defaults = { commune: 'Cocody', communeChosen: false, onboarded: false };
  expect(parsePreferences('{oups')).toEqual(defaults);
  expect(parsePreferences('{"commune":"Paris","onboarded":"oui"}')).toEqual(defaults);
  expect(parsePreferences(null)).toEqual(defaults);
  // Une présentation « passée » avant que la commune soit obligatoire : la commune sera redemandée.
  expect(parsePreferences('{"commune":"Cocody","onboarded":true}')).toEqual(defaults);
  expect(parsePreferences('{"commune":"Marcory","communeChosen":true,"onboarded":true}')).toEqual({ commune: 'Marcory', communeChosen: true, onboarded: true });
});

test('déjà connecté et présentation vue : le lancement mène directement à l’accueil, sans bouton « Commencer »', async () => {
  await AsyncStorage.setItem('porchub.preferences.v1', JSON.stringify({ commune: 'Cocody', communeChosen: true, onboarded: true }));
  await AsyncStorage.setItem('porchub.moi.v1', JSON.stringify({ session: '0700000101', names: { '0700000101': 'Aya' } }));
  await start();
  await waitFor(() => expect(screen).toHavePathname('/accueil'));
  expect(screen.queryByRole('button', { name: 'Commencer' })).toBeNull();
});

test('connecté mais présentation pas encore vue : l’écran « Commencer » reste', async () => {
  await AsyncStorage.setItem('porchub.moi.v1', JSON.stringify({ session: '0700000101', names: { '0700000101': 'Aya' } }));
  await start();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Commencer' })).toBeEnabled());
  expect(screen).toHavePathname('/');
});

test('une vraie version sans serveur relié est refusée (jamais de mode test publié)', () => {
  const { releaseWithoutServer } = require('@/lib/config');
  const dev = (globalThis as { __DEV__?: boolean }).__DEV__;
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  try {
    (globalThis as { __DEV__?: boolean }).__DEV__ = false;
    delete process.env.EXPO_PUBLIC_SUPABASE_URL;
    delete process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    expect(releaseWithoutServer()).toBe(true);
    process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://abc.supabase.co';
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_x';
    expect(releaseWithoutServer()).toBe(false);
    (globalThis as { __DEV__?: boolean }).__DEV__ = true;
    delete process.env.EXPO_PUBLIC_SUPABASE_URL;
    expect(releaseWithoutServer()).toBe(false); // développement : le mode test reste permis
  } finally {
    (globalThis as { __DEV__?: boolean }).__DEV__ = dev;
    if (url === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_URL; else process.env.EXPO_PUBLIC_SUPABASE_URL = url;
    if (key === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY; else process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = key;
  }
});
