import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { offerError, parseOffer, timeLeft } from '@/data/offers';
import { server } from '@/data/server';

jest.mock('expo-location', () => ({ requestForegroundPermissionsAsync: jest.fn(), getCurrentPositionAsync: jest.fn(), Accuracy: { Balanced: 3 } }));
jest.mock('@react-native-community/slider', () => {
  const { View } = require('react-native');
  return { __esModule: true, default: (props: object) => <View testID="curseur" {...props} /> };
});

const NOW = Date.parse('2026-11-26T19:00:00Z');
const press = async (name: string | RegExp) => { await fireEvent.press(await screen.findByRole('button', { name })); };
const type = async (label: string, value: string) => { await fireEvent.changeText(await screen.findByLabelText(label), value); };
const wait = async (ms = 0) => { await act(async () => { jest.advanceTimersByTime(ms); }); await act(async () => {}); };
const sees = (t: string | RegExp) => screen.queryAllByText(t).length > 0;
const OFFER = { spotId: 'tantie-awa', title: 'Braisé -10 % ce soir', details: 'Sur place', price: 2500, endsAt: NOW + 3 * 3600e3 };

const start = async (url: string, me: object = { session: '0700000001', names: { '0700000001': 'Aya' } }) => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(NOW));
  await AsyncStorage.clear();
  await AsyncStorage.setItem('porchub.moi.v1', JSON.stringify(me));
  await renderRouter('src/app', { initialUrl: url });
  await wait();
};
afterEach(() => jest.restoreAllMocks());

describe('données des offres', () => {
  test('une ligne du serveur abîmée est ignorée', () => {
    expect(parseOffer({ spot_id: 'a', title: 'Offre', details: null, price: '2500', ends_at: '2026-11-26T22:00:00Z' })).toEqual({ spotId: 'a', title: 'Offre', details: '', price: 2500, endsAt: Date.parse('2026-11-26T22:00:00Z') });
    expect(parseOffer({ spot_id: 'a', title: 'Offre', price: null, ends_at: '2026-11-26T22:00:00Z' })?.price).toBeNull();
    for (const bad of [null, {}, { spot_id: 'a', title: '', ends_at: '2026-11-26T22:00:00Z' }, { spot_id: 'a', title: 'x', ends_at: 'demain' }, { spot_id: 'a', title: 'x', price: 'abc', ends_at: '2026-11-26T22:00:00Z' }]) expect(parseOffer(bad)).toBeNull();
  });

  test('règles de saisie', () => {
    expect(offerError('ab', '', '')).toMatch(/quelques mots/);
    expect(offerError('x'.repeat(61), '', '')).toMatch(/trop longue/);
    expect(offerError('Braisé', 'y'.repeat(201), '')).toMatch(/détail est trop long/);
    expect(offerError('Braisé', '', '25,5')).toMatch(/nombre en francs/);
    expect(offerError('Braisé', '', '0')).toMatch(/au moins 1 franc/);
    expect(offerError('Braisé -10 %', '', '')).toBeNull();
    expect(offerError('Braisé -10 %', 'Sur place', '2500')).toBeNull();
  });

  test('temps restant', () => {
    expect(timeLeft(NOW + 25 * 60e3, NOW)).toBe('Encore 25 min');
    expect(timeLeft(NOW + 3 * 3600e3, NOW)).toBe('Encore 3 h');
    expect(timeLeft(NOW + 3.5 * 3600e3, NOW)).toBe('Encore 3 h 30');
    expect(timeLeft(NOW + 12 * 3600e3, NOW)).toBe('Encore 12 h');
    expect(timeLeft(NOW, NOW)).toBeNull();
  });
});

describe('côté clients', () => {
  test('la liste montre les offres en cours (bandeau, étiquette) ; une offre échue disparaît', async () => {
    jest.spyOn(server(), 'offers').mockResolvedValue([OFFER, { ...OFFER, spotId: 'autre', endsAt: NOW - 1000 }]);
    await start('/liste');
    expect(sees('Offres du jour')).toBe(true);
    expect(screen.getByRole('button', { name: 'Offre chez Chez Tantie Awa : Braisé -10 % ce soir' })).toBeTruthy();
    expect(screen.getByLabelText('Offre du jour : Braisé -10 % ce soir')).toBeTruthy();
    expect(screen.queryAllByLabelText(/^Offre du jour :/)).toHaveLength(1);
  });

  test('sans offre, rien de plus sur la liste', async () => {
    jest.spyOn(server(), 'offers').mockResolvedValue([]);
    await start('/liste');
    expect(sees('Offres du jour')).toBe(false);
  });

  test('la fiche du spot affiche l’offre avec le temps restant', async () => {
    jest.spyOn(server(), 'offers').mockResolvedValue([OFFER]);
    await start('/spot/tantie-awa');
    expect(screen.getByLabelText('Offre du jour : Braisé -10 % ce soir. Encore 3 h.')).toBeTruthy();
    expect(sees(/Braisé -10 % ce soir · 2[  ]?500 F/)).toBe(true);
  });
});
