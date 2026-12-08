/** Les écrans quand le serveur est relié (réponses simulées). */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import type { Review } from '@/data/details';
import { server } from '@/data/server';
import { SPOTS } from '@/data/spots';

jest.mock('expo-location', () => ({ requestForegroundPermissionsAsync: jest.fn(), getCurrentPositionAsync: jest.fn(), Accuracy: { Balanced: 3 } }));

const PHONE = '0700000001';
const OTHER = '00000000-0000-0000-0000-00000000000b';
const press = async (name: string | RegExp, role: 'button' | 'tab' | 'checkbox' = 'button') => { await fireEvent.press(await screen.findByRole(role, { name })); };
const wait = async (ms = 0) => { await act(async () => { jest.advanceTimersByTime(ms); }); await act(async () => {}); };
const sees = (t: string | RegExp) => screen.queryAllByText(t).length > 0;
const saved = async () => JSON.parse((await AsyncStorage.getItem('porchub.moi.v1')) ?? '{}');
const zoe: Review = { id: '00000000-0000-0000-0000-0000000000c1', authorId: OTHER, author: 'Zoé', commune: 'Marcory', daysAgo: 1, stars: 4, text: 'Vrai avis en ligne', useful: 0 };

type Fakes = Partial<ReturnType<typeof server>>;
const online = (fakes: Fakes = {}) => {
  const remote = server();
  jest.replaceProperty(remote, 'online', true);
  const all: Fakes = {
    spots: async () => SPOTS, spotReviews: async () => [zoe], myReviews: async () => [], blocks: async () => [], library: async () => null,
    saveLibrary: async () => true, saveReview: async () => ({ ok: true }), deleteReview: async () => ({ ok: true }), report: async () => ({ ok: true }), block: async () => true, unblock: async () => true,
    ...fakes,
  };
  const spies = {} as Record<string, jest.SpyInstance>;
  for (const [name, fn] of Object.entries(all)) spies[name] = jest.spyOn(remote, name as 'spots').mockImplementation(fn as never);
  return spies;
};
const start = async (url: string, me: object = { session: PHONE }) => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-11-26T19:00:00Z'));
  await AsyncStorage.clear();
  await AsyncStorage.setItem('porchub.moi.v1', JSON.stringify(me));
  await renderRouter('src/app', { initialUrl: url });
  await wait();
};
afterEach(() => jest.restoreAllMocks());

test('les spots du serveur remplacent ceux intégrés et sont gardés pour plus tard', async () => {
  online({ spots: async () => [{ ...SPOTS[0], name: 'Nom venu du serveur' }] });
  await start('/liste');
  expect(sees('1 spot · Cocody')).toBe(true);
  expect(sees('Nom venu du serveur')).toBe(true);
  expect(await AsyncStorage.getItem('porchub.spots.v1')).toContain('Nom venu du serveur');
});

test('un serveur sans aucun spot publié vide la carte et le cache du téléphone (plus de spots fantômes)', async () => {
  online({ spots: async () => [] });
  await start('/liste');
  expect(sees('Chez Tantie Awa')).toBe(false);
  expect(sees('Nom venu du serveur')).toBe(false);
  expect(await AsyncStorage.getItem('porchub.spots.v1')).toBe('[]');
});

test('un serveur qui ne répond pas ne montre jamais les spots d’essai intégrés', async () => {
  online({ spots: async () => undefined });
  await start('/liste');
  expect(sees('Chez Tantie Awa')).toBe(false);
});

test('fiche : les vrais avis s’affichent avant les exemples, qui sont signalés comme tels', async () => {
  online();
  await start('/spot/tantie-awa');
  expect(sees('Vrai avis en ligne')).toBe(true);
  expect(screen.getAllByText(/avis d’exemple/)).toHaveLength(3);
});

test('fiche : une panne des avis est dite clairement', async () => {
  online({ spotReviews: async () => undefined });
  await start('/spot/grill-atchan');
  expect(sees('Impossible de charger les avis pour le moment.')).toBe(true);
});

test('avis refusé par le serveur : message, texte conservé, rien enregistré ; puis réussite', async () => {
  const spies = online();
  spies.saveReview.mockResolvedValueOnce({ ok: false, message: 'Pas de réponse du serveur.' });
  await start('/spot/tantie-awa/avis');
  await press('Note globale : 5 sur 5');
  await fireEvent.changeText(screen.getByLabelText('Ton commentaire'), 'Mon texte');
  await press('Publier mon avis');
  await wait();
  expect(sees('Pas de réponse du serveur.')).toBe(true);
  expect(screen.getByLabelText('Ton commentaire').props.value).toBe('Mon texte');
  expect((await saved()).reviews).toEqual([]);
  await press('Publier mon avis');
  await wait();
  expect(screen).toHavePathname('/spot/tantie-awa/merci');
  expect(screen.getByTestId('confettis')).toBeTruthy();
  expect(sees(/Mode test/)).toBe(false);
  expect(spies.saveReview).toHaveBeenLastCalledWith(expect.objectContaining({ spotId: 'tantie-awa', stars: 5, text: 'Mon texte' }), 'Cocody');
});

test('à la connexion, les avis du compte sont ceux du serveur', async () => {
  online({ myReviews: async (owner) => [{ spotId: 'tantie-awa', owner, stars: 3, text: 'Depuis un autre téléphone', updatedAt: Date.parse('2026-11-25T10:00:00Z'), criteria: { Goût: 0, Portion: 0, Accueil: 0, Prix: 0 } }] });
  await start('/mes-avis');
  expect(sees('Depuis un autre téléphone')).toBe(true);
});

test('suppression refusée : l’avis reste', async () => {
  const review = { spotId: 'tantie-awa', owner: PHONE, stars: 3, text: 'Je reste', updatedAt: 0, criteria: {} };
  online({ myReviews: async () => undefined, deleteReview: async () => ({ ok: false, message: 'Ça n’a pas marché.' }) });
  await start('/mes-avis', { session: PHONE, reviews: [review] });
  await press('Supprimer');
  await press('Supprimer l’avis');
  await wait();
  expect(sees('Ça n’a pas marché.')).toBe(true);
  expect((await saved()).reviews).toHaveLength(1);
});

test('favoris : réunis à la connexion puis envoyés ; un échec est retenté', async () => {
  const spies = online({ library: async () => [{ id: 'preferes', name: 'Mes préférés', spotIds: ['chez-nanan'] }] });
  spies.saveLibrary.mockResolvedValueOnce(false);
  await start('/favoris', { session: PHONE, lists: [{ id: 'a-tester', name: 'À tester', spotIds: ['tantie-awa'] }] });
  await wait(700);
  expect(spies.saveLibrary).toHaveBeenCalledTimes(1);
  expect((await saved()).listsDirty).toBe(true);
  await wait(20000);
  await wait(700);
  expect(spies.saveLibrary).toHaveBeenCalledTimes(2);
  expect(spies.saveLibrary.mock.calls[1][0].map((l: { spotIds: string[] }) => l.spotIds)).toEqual([['tantie-awa'], ['chez-nanan']]);
  expect((await saved()).listsDirty).toBe(false);
});

test('favoris : rien n’est envoyé tant que ceux du compte n’ont pas été lus', async () => {
  const spies = online({ library: async () => undefined });
  await start('/favoris', { session: PHONE, lists: [{ id: 'a-tester', name: 'À tester', spotIds: ['tantie-awa'] }] });
  await wait(1000);
  expect(spies.saveLibrary).not.toHaveBeenCalled();
});

test('sans compte, la fiche renvoie à la connexion et rien n’est demandé ni envoyé', async () => {
  const spies = online();
  await start('/spot/tantie-awa', { session: null });
  expect(screen).toHavePathname('/connexion');
  await wait(1000);
  for (const name of ['saveLibrary', 'library', 'myReviews', 'blocks']) expect(spies[name]).not.toHaveBeenCalled();
});

test('signalement envoyé avec l’avis visé ; un refus s’affiche', async () => {
  const spies = online();
  spies.report.mockResolvedValueOnce({ ok: false, message: 'Trop de signalements envoyés. Réessaie plus tard.' });
  await start('/spot/tantie-awa');
  await press('Signaler ou bloquer Zoé');
  await press('Signaler cet avis');
  await press('Faux avis');
  await press('Envoyer le signalement');
  await wait();
  expect(sees(/Trop de signalements/)).toBe(true);
  await press('Envoyer le signalement');
  await wait();
  expect(sees('Merci. Il a bien été enregistré.')).toBe(true);
  expect(spies.report).toHaveBeenLastCalledWith('tantie-awa', 'Faux avis', zoe.id);
});

test('blocage puis déblocage : le serveur est prévenu ; un déblocage raté ne ment pas', async () => {
  const spies = online();
  spies.unblock.mockResolvedValueOnce(false);
  await start('/spot/tantie-awa');
  await press('Signaler ou bloquer Zoé');
  await press('Bloquer Zoé');
  await wait();
  expect(sees('Vrai avis en ligne')).toBe(false);
  expect(spies.block).toHaveBeenCalledWith({ id: OTHER, name: 'Zoé' });
  await press('Retour');
  await press('Onglet Profil', 'tab');
  await press('Personnes bloquées : 1');
  await press('Débloquer Zoé');
  await wait();
  expect(sees('Le déblocage a échoué. Vérifie ta connexion.')).toBe(true);
  expect((await saved()).blocked).toHaveLength(1);
  await press('Débloquer Zoé');
  await wait();
  expect((await saved()).blocked).toEqual([]);
});

test('déconnexion : les derniers favoris partent d’abord, puis quittent le téléphone', async () => {
  const spies = online();
  await start('/profil', { session: PHONE, listsOwner: PHONE, listsDirty: true, lists: [{ id: 'a-tester', name: 'À tester', spotIds: ['tantie-awa'] }] });
  await press('Se déconnecter');
  await wait();
  expect(spies.saveLibrary).toHaveBeenCalled();
  expect((await saved()).lists[0].spotIds).toEqual([]);
});
