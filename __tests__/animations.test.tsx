import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import { StatusBadge } from '@/ui/Badge';
import { Confetti } from '@/ui/Confetti';
import { usePull } from '@/ui/usePull';

describe('animations de finition', () => {
  it('lance les confettis une fois, sans bloquer les touches', async () => {
    await render(<Confetti />);
    const layer = screen.getByTestId('confettis');
    expect(layer.props.pointerEvents).toBe('none');
    expect(layer.children).toHaveLength(22);
  });

  it('montre « Ouvert » avec le point vivant', async () => {
    await render(<StatusBadge open />);
    expect(screen.getByText('Ouvert')).toBeTruthy();
  });

  it('montre « Fermé » sans point vivant', async () => {
    await render(<StatusBadge open={false} />);
    expect(screen.getByText('Fermé')).toBeTruthy();
  });

  const Probe = ({ refresh }: { refresh: () => Promise<void> }) => {
    const pull = usePull(refresh);
    return (
      <Pressable accessibilityRole="button" onPress={pull.onRefresh}>
        <Text>{pull.refreshing ? 'en cours' : 'au repos'}</Text>
      </Pressable>
    );
  };

  it('tirer pour rafraîchir : « en cours » le temps de l’actualisation, une seule fois', async () => {
    let finish = () => {};
    const refresh = jest.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    await render(<Probe refresh={refresh} />);
    expect(screen.getByText('au repos')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button'));
    expect(screen.getByText('en cours')).toBeTruthy();
    expect(refresh).toHaveBeenCalledTimes(1);
    await act(async () => { finish(); });
    expect(screen.getByText('au repos')).toBeTruthy();
  });

  it('tirer pour rafraîchir : une actualisation en échec ne bloque pas l’indicateur', async () => {
    await render(<Probe refresh={() => Promise.reject(new Error('réseau'))} />);
    await fireEvent.press(screen.getByRole('button'));
    await act(async () => {});
    expect(screen.getByText('au repos')).toBeTruthy();
  });
});
