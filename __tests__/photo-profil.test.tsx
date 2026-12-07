import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { avatarPath, avatarStore } from '@/lib/avatarStore';
import { MeProvider } from '@/state/me';
import { ProfilePhoto } from '@/ui/ProfilePhoto';

const pick = jest.fn();
beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('porchub.moi.v1', JSON.stringify({ session: '0700000101', names: { '0700000101': 'Aya' } }));
  (ImagePicker as unknown as { launchImageLibraryAsync: jest.Mock }).launchImageLibraryAsync = pick.mockReset();
});

const show = async () => {
  await render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
      <MeProvider><ProfilePhoto initials="A" /></MeProvider>
    </SafeAreaProvider>,
  );
  await act(async () => {});
};
const press = async (name: string) => { await fireEvent.press(await screen.findByRole('button', { name })); };

describe('photo de profil (sans serveur : gardée sur le téléphone)', () => {
  it('ajoute une photo, la garde au prochain lancement, puis la retire', async () => {
    pick.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///photo.jpg' }] });
    await show();
    await press('Ajouter une photo de profil');
    await press('Choisir une photo');
    expect(pick).toHaveBeenCalledWith(expect.objectContaining({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1] }));
    expect(await screen.findByRole('button', { name: 'Changer ma photo de profil' })).toBeTruthy();
    expect(JSON.parse((await AsyncStorage.getItem('porchub.photo.v1'))!)).toEqual({ account: '0700000101', uri: 'file:///photo.jpg' });

    await screen.unmount();
    await show();
    expect(await screen.findByRole('button', { name: 'Changer ma photo de profil' })).toBeTruthy();

    await press('Changer ma photo de profil');
    await press('Retirer ma photo');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ajouter une photo de profil' })).toBeTruthy());
    expect(await AsyncStorage.getItem('porchub.photo.v1')).toBeNull();
  });

  it('un choix annulé ne change rien', async () => {
    pick.mockResolvedValue({ canceled: true, assets: null });
    await show();
    await press('Ajouter une photo de profil');
    await press('Choisir une photo');
    expect(screen.getByRole('button', { name: 'Ajouter une photo de profil' })).toBeTruthy();
    expect(await AsyncStorage.getItem('porchub.photo.v1')).toBeNull();
  });
});

describe('stockage de la photo (serveur)', () => {
  const fake = (calls: unknown[], over: Record<string, unknown> = {}) => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u-1' } } } }) },
    storage: {
      from: (bucket: string) => ({
        upload: async (...a: unknown[]) => { calls.push(['upload', bucket, ...a]); return { error: null }; },
        remove: async (...a: unknown[]) => { calls.push(['remove', bucket, ...a]); return { error: null }; },
        list: async (...a: unknown[]) => { calls.push(['list', bucket, ...a]); return { data: [{ name: 'avatar.jpg' }], error: null }; },
        createSignedUrl: async (...a: unknown[]) => { calls.push(['url', bucket, ...a]); return { data: { signedUrl: 'https://x/y?token=1' }, error: null }; },
        ...over,
      }),
    },
  }) as never;

  it('envoie dans le dossier de la personne, avec remplacement', async () => {
    const calls: unknown[] = [];
    expect(await avatarStore(fake(calls)).upload(new ArrayBuffer(4), 'image/jpeg')).toBeNull();
    expect(calls[0]).toEqual(['upload', 'avatars', avatarPath('u-1'), expect.any(ArrayBuffer), { contentType: 'image/jpeg', upsert: true }]);
    expect(avatarPath('u-1')).toBe('u-1/avatar.jpg');
  });

  it('retire et lit la photo ; sans photo, pas d’adresse', async () => {
    const calls: unknown[] = [];
    const store = avatarStore(fake(calls));
    expect(await store.remove()).toBeNull();
    expect(await store.url()).toBe('https://x/y?token=1');
    const none = avatarStore(fake([], { list: async () => ({ data: [], error: null }) }));
    expect(await none.url()).toBeNull(); // pas de photo : aucune adresse demandée
    const missing = avatarStore(fake([], { createSignedUrl: async () => ({ data: null, error: { message: 'Object not found' } }) }));
    expect(await missing.url()).toBeNull();
  });

  it('sans compte, rien n’est envoyé', async () => {
    const client = { auth: { getSession: async () => ({ data: { session: null } }) }, storage: { from: () => ({}) } } as never;
    expect(await avatarStore(client).upload(new ArrayBuffer(1), 'image/jpeg')).toBeInstanceOf(Error);
    expect(await avatarStore(client).url()).toBeNull();
  });
});
