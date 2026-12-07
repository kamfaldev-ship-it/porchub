/** Vidéos : règles, écrans vendeur 09 à 12, 17, 31, 32 et lecture côté client. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { setPendingVideo } from '@/data/pendingVideo';
import { server } from '@/data/server';
import { SPOTS } from '@/data/spots';
import { activeVideos, durationLabel, LocalVideo, megabytes, mimeOf, move, parseVideo, VendorVideo, videoError, videoNotices } from '@/data/videos';

const video = (patch: Partial<VendorVideo> = {}): VendorVideo => ({ id: 'a', path: 'u/a.mp4', caption: 'Porc du jour', duration: 18, status: 'approved', refusal: '', createdAt: 1, reviewedAt: 2, ...patch });
const FILMED: LocalVideo = { uri: 'file:///film.mp4', mime: 'video/mp4', seconds: 18, size: 4 * 1024 * 1024, source: 'camera' };
const mock = (global as any).mockVideo;

const press = async (name: string | RegExp) => { await fireEvent.press(await screen.findByRole('button', { name })); };
const wait = async (ms = 0) => { await act(async () => { jest.advanceTimersByTime(ms); }); await act(async () => {}); };
const sees = (t: string | RegExp) => screen.queryAllByText(t).length > 0;

const online = (fakes: Record<string, (...args: never[]) => unknown> = {}) => {
  const remote = server();
  jest.replaceProperty(remote, 'online', true);
  const done = async () => ({ ok: true as const });
  const all = {
    spots: async () => undefined, spotReviews: async () => [], myReviews: async () => [], blocks: async () => [], library: async () => null,
    saveLibrary: async () => true, mySpot: async () => null, replies: async () => [], recordEvent: async () => {}, media: async () => [],
    videos: async () => [], videoUrl: async () => 'https://exemple.test/v.mp4', uploadVideo: async () => ({ ok: true as const, id: 'a' }), orderVideos: done, deleteVideo: done, ...fakes,
  };
  const spies = {} as Record<string, jest.SpyInstance>;
  for (const [name, fn] of Object.entries(all)) spies[name] = jest.spyOn(remote, name as 'spots').mockImplementation(fn as never);
  return spies;
};

const start = async (url: string, session: string | null = '0700000001') => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-11-26T19:00:00Z'));
  await AsyncStorage.clear();
  await AsyncStorage.setItem('porchub.moi.v1', JSON.stringify({ session }));
  await renderRouter('src/app', { initialUrl: url });
  await wait();
};
beforeEach(() => {
  setPendingVideo(null);
  mock.camera = { granted: true, canAskAgain: true };
  mock.record = () => Promise.resolve({ uri: 'file:///film.mp4' });
  mock.pick = () => Promise.resolve({ canceled: true, assets: null });
  mock.stop = jest.fn();
  mock.players.length = 0;
});
afterEach(() => jest.restoreAllMocks());

describe('règles', () => {
  test('durée, poids et format vérifiés avant l’envoi', () => {
    expect(videoError(18, 4e6, 'video/mp4')).toBeNull();
    expect(videoError(null, null, 'video/quicktime')).toBeNull();
    expect(videoError(4, 1, 'video/mp4')).toMatch(/trop courte/);
    expect(videoError(31, 1, 'video/mp4')).toMatch(/trop longue/);
    expect(videoError(20, 21 * 1024 * 1024, 'video/mp4')).toMatch(/21,0 Mo/);
    expect(videoError(20, 1, 'video/webm')).toMatch(/format/);
    expect(mimeOf('a.MOV')).toBe('video/quicktime');
    expect(mimeOf('blob:x', 'video/mp4')).toBe('video/mp4');
    expect([durationLabel(7), megabytes(1572864)]).toEqual(['0:07', '1,5 Mo']);
  });

  test('liste du serveur, ordre, quota et nouvelles', () => {
    expect(parseVideo({ id: 'a', path: 'p', status: 'approved', duration: 12, reviewed_at: '2026-11-26T10:00:00Z' })?.duration).toBe(12);
    expect(parseVideo({ id: 'a', path: 'p', status: 'autre' })).toBeNull();
    expect(move([1, 2, 3], 2, 0)).toEqual([3, 1, 2]);
    expect(move([1, 2], 0, -1)).toEqual([1, 2]);
    expect(activeVideos([video(), video({ status: 'refused' }), video({ status: 'pending' })])).toBe(2);
    expect(videoNotices([video(), video({ id: 'b', status: 'pending', reviewedAt: 0 }), video({ id: 'c', status: 'refused' })]).map((n) => n.text)).toEqual(['Ta vidéo est publiée', 'Une vidéo n’est pas passée']);
  });
});

describe('écrans', () => {
  test('sans compte : connexion', async () => {
    online();
    await start('/vendeur/video/galerie', null);
    expect(screen.getByLabelText('Ton numéro WhatsApp')).toBeTruthy();
  });

  test('09 et 11 · importer : compression demandée, vidéo trop longue bloquée', async () => {
    online();
    const pick = jest.fn().mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///long.mov', mimeType: 'video/quicktime', duration: 42000, fileSize: 5e6 }] });
    mock.pick = pick;
    await start('/vendeur/video/guide');
    await press('Importer une vidéo');
    await wait();
    expect(pick.mock.calls[0][0]).toMatchObject({ mediaTypes: ['videos'], allowsEditing: true, videoMaxDuration: 30 });
    expect(sees(/trop longue/)).toBe(true);
    expect(screen.getByRole('button', { name: 'Voir l’aperçu' })).toBeDisabled();
  });

  test('09 et 10 · filmer en qualité choisie ; trop court : on recommence', async () => {
    online();
    let finish: (v: { uri: string }) => void = () => {};
    const record = jest.fn(() => new Promise<{ uri: string }>((resolve) => { finish = resolve; }));
    mock.record = record;
    await start('/vendeur/video/guide');
    await press('Standard');
    await press('Filmer maintenant');
    await wait();
    await press('Commencer à filmer');
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ maxDuration: 30, maxFileSize: 20 * 1024 * 1024 }));
    expect(screen.getByRole('button', { name: 'Changer de caméra' })).toBeDisabled();
    await wait(2000);
    await press('Arrêter');
    expect(mock.stop).toHaveBeenCalled();
    await act(async () => finish({ uri: 'file:///court.mp4' }));
    expect(sees(/Trop court/)).toBe(true);
    await press('Commencer à filmer');
    await wait(12000);
    await act(async () => finish({ uri: 'file:///bon.mp4' }));
    await wait();
    expect(sees('12 s')).toBe(true);
  });

  test('10 · sans autorisation : on explique, et on peut importer', async () => {
    online();
    mock.camera = { granted: false, canAskAgain: false };
    await start('/vendeur/video/filmer');
    expect(screen.getByRole('button', { name: 'Ouvrir les réglages' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Importer une vidéo' })).toBeTruthy();
  });

  test('11 et 12 sans vidéo prête renvoient au guide', async () => {
    online();
    await start('/vendeur/video/apercu');
    expect(sees('Filme ton spot en 4 conseils.')).toBe(true);
  });

  test('12 · un seul envoi ; l’échec garde la saisie ; la réussite montre le suivi', async () => {
    let answers = 0;
    const spies = online({
      uploadVideo: async () => (answers++ ? { ok: true as const, id: 'a' } : { ok: false as const, message: 'Pas de réponse du serveur.' }),
      videos: async () => [video({ status: 'pending' })],
    });
    setPendingVideo(FILMED);
    await start('/vendeur/video/apercu');
    await fireEvent.changeText(screen.getByLabelText('Légende (facultatif)'), '  Porc du jour ');
    await press('Envoyer la vidéo');
    await wait();
    expect(sees('Pas de réponse du serveur.')).toBe(true);
    await press('Envoyer la vidéo');
    await wait();
    expect(spies.uploadVideo).toHaveBeenLastCalledWith(FILMED, 'Porc du jour', 18);
    expect(sees('On regarde ta vidéo.')).toBe(true);
    expect(screen.getByLabelText('Vérification en cours : en cours')).toBeTruthy();
  });

  test('32 · refus expliqué', async () => {
    online({ videos: async () => [video({ status: 'refused', refusal: 'trop sombre' })] });
    await start('/vendeur/video/statut?id=a');
    expect(sees('Raison : trop sombre')).toBe(true);
  });

  test('17 · réordonner, regarder, retirer avec confirmation', async () => {
    const spies = online({ videos: async () => [video(), video({ id: 'b', caption: 'Le grill', status: 'pending' })] });
    await start('/vendeur/video/galerie');
    expect(screen.getByRole('button', { name: 'Monter la vidéo 1' })).toBeDisabled();
    await press('Descendre la vidéo 1');
    expect(screen.getByRole('button', { name: 'Ajouter une vidéo' })).toBeDisabled();
    await press('Enregistrer l’ordre');
    await wait();
    expect(spies.orderVideos).toHaveBeenLastCalledWith(['b', 'a']);
    await press('Regarder la vidéo 1');
    await wait();
    expect(mock.players.at(-1).playing).toBe(true);
    await press('Fermer');
    await press('Retirer la vidéo 1');
    expect(spies.deleteVideo).not.toHaveBeenCalled();
    await press('Oui, la retirer');
    await wait();
    expect(spies.deleteVideo).toHaveBeenCalledTimes(1);
  });

  test('17 · six vidéos : ajout bloqué ; serveur muet : réessayer', async () => {
    online({ videos: async () => Array.from({ length: 6 }, (_, i) => video({ id: String(i) })) });
    await start('/vendeur/video/galerie');
    expect(screen.getByRole('button', { name: 'Ajouter une vidéo' })).toBeDisabled();
    jest.restoreAllMocks();
    online({ videos: async () => undefined });
    await start('/vendeur/video/galerie');
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeTruthy();
  });

  test('client : la vidéo d’un vrai spot se lance seule, sauf en économie de données', async () => {
    const real = { ...SPOTS[0], id: 'v-1', name: 'Vrai Spot', isTest: false };
    for (const [lite, autoplay] of [[false, true], [true, false]]) {
      jest.restoreAllMocks();
      mock.players.length = 0;
      online({ spots: async () => [real], media: async () => [{ id: 'a', caption: 'Porc du jour', duration: 18, url: 'https://exemple.test/a.mp4' }, { id: 'b', caption: '', duration: 9, url: 'https://exemple.test/b.mp4' }] });
      jest.useFakeTimers();
      await AsyncStorage.clear();
      await AsyncStorage.setItem('porchub.moi.v1', JSON.stringify({ session: '0700000001', lite }));
      await renderRouter('src/app', { initialUrl: '/spot/v-1' });
      await wait();
      await wait();
      expect(sees('Porc du jour')).toBe(true);
      expect(mock.players.at(-1)).toMatchObject({ source: 'https://exemple.test/a.mp4', playing: autoplay });
      await press('Voir la vidéo 2');
      expect(mock.players.at(-1).source).toBe('https://exemple.test/b.mp4');
    }
  });
});
