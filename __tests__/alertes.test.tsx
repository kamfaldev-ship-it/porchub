/** Alertes sur le téléphone : ce qui est nouveau, le réglage et l'ouverture du bon écran. */
import { Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { MAX_SEPARATE, newAlerts, parseSettings, parseTarget, Snapshot } from '@/data/alerts';
import { server } from '@/data/server';
import type { VendorReview } from '@/data/space';
import { EMPTY_DRAFT } from '@/data/vendor';
import type { VendorVideo } from '@/data/videos';
import { CHECK_LITE_MS, CHECK_MS, targetHref } from '@/state/alerts';

const mock = (global as any).mockAlerts;
const spot = (patch = {}) => ({ id: 'v-1', draft: { ...EMPTY_DRAFT, name: 'Chez Test' }, published: false, refusal: '', ...patch });
const video = (patch: Partial<VendorVideo> = {}): VendorVideo => ({ id: 'vid-1', path: 'u/a.mp4', caption: 'Porc du jour', duration: 10, status: 'pending', refusal: '', createdAt: 1, reviewedAt: 0, ...patch });
const review = (id: string, patch: Partial<VendorReview> = {}): VendorReview => ({ id, author: 'Awa', commune: 'Cocody', stars: 4, text: 'Très bon', createdAt: 1, updatedAt: 1, reply: '', ...patch });
const titles = (r: ReturnType<typeof newAlerts>) => r.alerts.map((a) => a.title);

describe('ce qui est nouveau', () => {
  const first: Snapshot = { spot: spot(), videos: [video()], reviews: [review('r1')], replies: [{ spotId: 's1', reviewId: 'm1', spotName: 'Boucherie' }] };

  test('la première lecture n’annonce pas le passé, puis chaque nouveauté une seule fois', () => {
    const start = newAlerts({}, first);
    expect(start.alerts).toEqual([]);
    const next: Snapshot = { spot: spot({ published: true }), videos: [video({ status: 'approved' })], reviews: [review('r1', { text: 'modifié' }), review('r2', { stars: 1, text: '' })] };
    const after = newAlerts(start.memory, next);
    expect(titles(after)).toEqual(['Ton spot est en ligne', 'Ta vidéo est publiée', 'Nouvel avis 1 étoile']);
    expect(after.alerts[2].body).toBe('De Awa');
    expect(newAlerts(after.memory, next).alerts).toEqual([]);
  });

  test('refus du spot ou d’une vidéo, et réponse d’un vendeur', () => {
    const { memory } = newAlerts({}, first);
    const after = newAlerts(memory, {
      spot: spot({ refusal: 'Adresse imprécise' }), videos: [video({ status: 'refused', refusal: 'Trop sombre' })],
      replies: [{ spotId: 's1', reviewId: 'm1', spotName: 'Boucherie' }, { spotId: 's2', reviewId: 'm2', spotName: 'Chez Awa' }],
    });
    expect(after.alerts.map((a) => [a.title, a.body])).toEqual([['Ton spot est à corriger', 'Adresse imprécise'], ['Une vidéo n’est pas passée', 'Trop sombre'], ['Réponse à ton avis', 'Chez Awa t’a répondu.']]);
  });

  test('une lecture en panne ne vide pas la mémoire et ne provoque pas de répétition', () => {
    const { memory } = newAlerts({}, first);
    const broken = newAlerts(memory, {});
    expect(broken).toEqual({ memory, alerts: [] });
    expect(newAlerts(broken.memory, first).alerts).toEqual([]);
    // Jamais lue à cause d'une panne : la première réussite reste silencieuse.
    expect(newAlerts(newAlerts({}, { spot: null }).memory, { reviews: [review('vieux')] }).alerts).toEqual([]);
  });

  test('beaucoup de nouveautés d’un coup : une seule alerte', () => {
    const { memory } = newAlerts({}, { reviews: [] });
    const many = newAlerts(memory, { reviews: Array.from({ length: MAX_SEPARATE + 2 }, (_, i) => review(`r${i}`)) });
    expect(titles(many)).toEqual([`${MAX_SEPARATE + 2} nouveautés`]);
  });

  test('données d’une alerte et réglage abîmés : écartés', () => {
    expect(parseTarget({ kind: 'reply', id: 's1' })).toEqual({ kind: 'reply', id: 's1' });
    for (const bad of [null, {}, { kind: 'autre', id: '' }, { kind: 'reply', id: '../x' }, { kind: 'reply', id: 4 }]) expect(parseTarget(bad)).toBeNull();
    expect(targetHref({ kind: 'video', id: 'a' })).toEqual({ pathname: '/vendeur/video/statut', params: { id: 'a' } });
    for (const bad of [null, '{', '[]', '{"on":"oui","memory":{"videos":"x"}}']) expect(parseSettings(bad)).toEqual({ on: false, memory: {} });
    expect(parseSettings('{"on":true,"memory":{"videos":["a",3]}}')).toEqual({ on: true, memory: { videos: ['a'] } });
  });
});

describe('dans l’application', () => {
  const wait = async (ms = 0) => { await act(async () => { jest.advanceTimersByTime(ms); }); await act(async () => {}); await act(async () => {}); };
  const shown = () => mock.shown.map((c: any) => c.title);
  let state: { videos: VendorVideo[]; replies: { spotId: string; reviewId: string }[] };
  let spies: { videos: jest.SpyInstance };

  const start = async (url: string) => {
    jest.useFakeTimers();
    await renderRouter('src/app', { initialUrl: url });
    await wait();
  };

  beforeEach(async () => {
    await AsyncStorage.clear();
    await AsyncStorage.setItem('porchub.moi.v1', JSON.stringify({ session: '0700000001' }));
    Object.assign(mock, { permission: { granted: false }, answer: { granted: true }, shown: [], channels: [], last: null });
    mock.listeners.clear();
    state = { videos: [video()], replies: [] };
    const remote = server();
    jest.replaceProperty(remote, 'online', true);
    const fakes = {
      spots: async () => undefined, blocks: async () => [], library: async () => null, saveLibrary: async () => true,
      mySpot: async () => spot(), myReviews: async () => [{ spotId: 's1', owner: '0700000001', stars: 4, text: '', updatedAt: 1, criteria: {} }],
      myReplies: async () => state.replies, vendorSpace: async () => undefined,
    };
    for (const [name, fn] of Object.entries(fakes)) jest.spyOn(remote, name as 'spots').mockImplementation(fn as never);
    spies = { videos: jest.spyOn(remote, 'videos').mockImplementation(async () => state.videos) };
  });
  afterEach(() => jest.restoreAllMocks());

  const toggle = () => screen.getByRole('switch', { name: 'Notifications' });

  test('éteint par défaut : rien n’est demandé ni vérifié', async () => {
    await start('/profil');
    await wait(CHECK_MS * 2);
    expect(toggle()).not.toBeChecked();
    expect(shown()).toEqual([]);
    expect(spies.videos).not.toHaveBeenCalled();
  });

  test('activer demande l’autorisation, confirme, puis annonce les nouveautés', async () => {
    await start('/profil');
    await fireEvent.press(toggle());
    await wait();
    expect(toggle()).toBeChecked();
    expect(shown()).toEqual(['Alertes activées']);
    state = { videos: [video({ status: 'approved' })], replies: [{ spotId: 's1', reviewId: 'm1' }] };
    await wait(CHECK_MS);
    expect(shown()).toEqual(['Alertes activées', 'Ta vidéo est publiée', 'Réponse à ton avis']);
    await wait(CHECK_MS);
    expect(shown()).toHaveLength(3);
    await fireEvent.press(screen.getByRole('button', { name: 'Envoyer une alerte d’essai' }));
    await wait();
    expect(shown()[3]).toBe('Alerte d’essai');
  });

  test('éteindre arrête les vérifications', async () => {
    await start('/profil');
    await fireEvent.press(toggle());
    await wait();
    await fireEvent.press(toggle());
    await wait();
    const calls = spies.videos.mock.calls.length;
    state.videos = [video({ status: 'approved' })];
    await wait(CHECK_MS * 3);
    expect([spies.videos.mock.calls.length, shown().length]).toEqual([calls, 1]);
  });

  test('autorisation refusée : l’interrupteur reste éteint et explique quoi faire', async () => {
    mock.answer = { granted: false };
    await start('/profil');
    await fireEvent.press(toggle());
    await wait();
    expect(toggle()).not.toBeChecked();
    expect(screen.getByText(/réglages du téléphone/)).toBeTruthy();
    expect(shown()).toEqual([]);
    // Après un refus, iOS ne repose pas la question : un bouton mène directement aux réglages.
    const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await fireEvent.press(screen.getByRole('button', { name: 'Ouvrir les réglages du téléphone' }));
    expect(settings).toHaveBeenCalledTimes(1);
    settings.mockRestore();
  });

  test('réglage gardé au redémarrage, sauf si l’autorisation a été retirée', async () => {
    await AsyncStorage.setItem('porchub.alertes.v1.0700000001', JSON.stringify({ on: true, memory: { videos: [] } }));
    mock.permission = { granted: true };
    state.videos = [video({ status: 'approved' })];
    await start('/profil');
    await wait();
    expect(toggle()).toBeChecked();
    // Publiée pendant que l'application était fermée : annoncée à la réouverture.
    expect(shown()).toEqual(['Ta vidéo est publiée']);
  });

  test('jamais réglé et téléphone qui autorise déjà : allumé d’office, sans alerte de confirmation', async () => {
    mock.permission = { granted: true };
    await start('/profil');
    await wait();
    expect(toggle()).toBeChecked();
    expect(shown()).toEqual([]);
    expect(JSON.parse((await AsyncStorage.getItem('porchub.alertes.v1.0700000001'))!)).toMatchObject({ on: true });
  });

  test('éteint par la personne : reste éteint, même si le téléphone autorise', async () => {
    await AsyncStorage.setItem('porchub.alertes.v1.0700000001', JSON.stringify({ on: false, memory: {} }));
    mock.permission = { granted: true };
    await start('/profil');
    await wait();
    expect(toggle()).not.toBeChecked();
  });

  test('autorisation retirée dans les réglages : éteint au redémarrage', async () => {
    await AsyncStorage.setItem('porchub.alertes.v1.0700000001', JSON.stringify({ on: true }));
    await start('/profil');
    expect(toggle()).not.toBeChecked();
  });

  test('en mode léger, les vérifications sont plus espacées', async () => {
    await AsyncStorage.setItem('porchub.moi.v1', JSON.stringify({ session: '0700000001', lite: true }));
    await AsyncStorage.setItem('porchub.alertes.v1.0700000001', JSON.stringify({ on: true }));
    mock.permission = { granted: true };
    await start('/profil');
    const calls = spies.videos.mock.calls.length;
    await wait(CHECK_MS);
    expect(spies.videos.mock.calls.length).toBe(calls);
    await wait(CHECK_LITE_MS - CHECK_MS);
    expect(spies.videos.mock.calls.length).toBe(calls + 1);
  });

  test('sans compte : le profil renvoie à la connexion, sans interrupteur', async () => {
    await AsyncStorage.clear();
    await (global as any).mockGuest();
    await start('/profil');
    expect(screen).toHavePathname('/connexion');
    expect(screen.queryByRole('switch', { name: 'Notifications' })).toBeNull();
  });

  test('toucher une alerte ouvre le bon écran ; des données douteuses ne font rien', async () => {
    await start('/profil');
    const tap = async (data: unknown) => {
      await act(async () => { mock.listeners.forEach((l: any) => l({ notification: { request: { content: { data } } } })); });
      await wait();
    };
    await tap({ kind: 'ailleurs', id: 'x' });
    expect(screen).toHavePathname('/profil');
    await tap({ kind: 'video', id: 'vid-1' });
    expect(screen).toHavePathname('/vendeur/video/statut');
  });
});
