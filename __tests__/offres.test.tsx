import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { discountLabel, offerAmounts, offerError, offerSentence, parseOffer, priceChange, timeLeft } from '@/data/offers';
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
const OFFER = { spotId: 'tantie-awa', title: 'Menu du soir', details: 'Sur place', price: 4000, oldPrice: 5000, discount: 1000, endsAt: NOW + 3 * 3600e3 };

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
    expect(parseOffer({ spot_id: 'a', title: 'Offre', details: null, price: '4000', old_price: 5000, discount: 1000, ends_at: '2026-11-26T22:00:00Z' })).toEqual({ spotId: 'a', title: 'Offre', details: '', price: 4000, oldPrice: 5000, discount: 1000, endsAt: Date.parse('2026-11-26T22:00:00Z') });
    expect(parseOffer({ spot_id: 'a', title: 'Offre', discount: 500, ends_at: '2026-11-26T22:00:00Z' })).toMatchObject({ price: null, oldPrice: null, discount: 500 });
    for (const bad of [null, {}, { spot_id: 'a', title: '', ends_at: '2026-11-26T22:00:00Z' }, { spot_id: 'a', title: 'x', ends_at: 'demain' }, { spot_id: 'a', title: 'x', price: 'abc', ends_at: '2026-11-26T22:00:00Z' }]) expect(parseOffer(bad)).toBeNull();
  });

  test('règles de saisie : l’avantage se dit en francs', () => {
    const base = { title: 'Menu du soir', details: '', mode: 'reduction' as const, discount: '1000', oldPrice: '', price: '' };
    expect(offerError({ ...base, title: 'ab' })).toMatch(/quelques mots/);
    expect(offerError({ ...base, title: 'x'.repeat(61) })).toMatch(/trop long/);
    expect(offerError({ ...base, details: 'y'.repeat(201) })).toMatch(/détail est trop long/);
    expect(offerError({ ...base, discount: '' })).toMatch(/réduction en francs/);
    expect(offerError({ ...base, discount: '10' })).toMatch(/au moins 50 francs/);
    expect(offerError(base)).toBeNull();
    const prix = { ...base, mode: 'prix' as const };
    expect(offerError({ ...prix, oldPrice: '5000' })).toMatch(/ancien prix et le nouveau/);
    expect(offerError({ ...prix, oldPrice: '5000', price: '5000' })).toMatch(/plus bas/);
    expect(offerError({ ...prix, oldPrice: '5000', price: '6000' })).toMatch(/plus bas/);
    expect(offerError({ ...prix, oldPrice: '5000', price: '0' })).toMatch(/au moins 1 franc/);
    expect(offerError({ ...prix, oldPrice: '5000', price: '4000' })).toBeNull();
    expect(offerAmounts(base)).toEqual({ oldPrice: null, price: null, discount: 1000 });
    expect(offerAmounts({ ...prix, oldPrice: '5000', price: '4000' })).toEqual({ oldPrice: 5000, price: 4000, discount: null });
  });

  test('phrases : réduction ou prix barré', () => {
    const o = { spotId: 'a', title: 'Braisé', details: '', price: null, oldPrice: null, discount: 1000, endsAt: 0 };
    expect(discountLabel(o)).toMatch(/^-1[  ]000 F$/);
    expect(priceChange(o)).toBeNull();
    expect(offerSentence(o)).toMatch(/^Braisé : -1[  ]000 F$/);
    expect(offerSentence({ ...o, title: 'Menu du soir', oldPrice: 5000, price: 4000 })).toMatch(/^Menu du soir : 5[  ]000 F → 4[  ]000 F$/);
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
    expect(screen.getByRole('button', { name: /^Offre chez Chez Tantie Awa : Menu du soir, -1.000 F$/ })).toBeTruthy();
    expect(screen.getByLabelText(/^Offre du jour : Menu du soir, -1.000 F$/)).toBeTruthy();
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
    expect(screen.getByLabelText(/^Offre du jour : Menu du soir, -1.000 F\. Encore 3 h\.$/)).toBeTruthy();
    expect(sees(/-1.000 F +·/)).toBe(true);
    expect(sees(/5.000 F → 4.000 F/)).toBe(true);
  });
});
