import { act, render, screen } from '@testing-library/react-native';
import { SPOTS } from '@/data/spots';
import { MeProvider } from '@/state/me';
import { SpotItem } from '@/ui/SpotItem';

jest.mock('@/data/server', () => ({
  server: () => ({
    online: true,
    media: async (id: string) => (id === 'avec-video' ? [{ id: 'v1', caption: '', duration: 12, url: 'https://v.test/v/a.mp4?e=1&s=2' }] : []),
  }),
}));

const spot = (id: string) => ({ ...SPOTS[0], id, isTest: false });
const show = async (id: string, video = true) => {
  await render(
    <MeProvider>
      <SpotItem video={video} spot={spot(id)} open distance={800} onPress={() => {}} />
    </MeProvider>,
  );
  await act(async () => {});
};

describe('vignette vidéo de la liste', () => {
  it('montre la vraie vidéo, avec son bouton lecture, quand le spot en a une', async () => {
    await show('avec-video');
    expect(await screen.findByTestId('vignette-video')).toBeTruthy();
  });

  it('sans vidéo : un emplacement calme, sans faux bouton lecture', async () => {
    await show('sans-video');
    expect(await screen.findByTestId('vignette-vide')).toBeTruthy();
    expect(screen.queryByTestId('vignette-video')).toBeNull();
  });

  it('une carte sans vignette demandée (carte de la carte) n’en affiche pas', async () => {
    await show('avec-video', false);
    expect(screen.queryByTestId('vignette-video')).toBeNull();
    expect(screen.queryByTestId('vignette-vide')).toBeNull();
  });
});
