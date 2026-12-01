import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { server } from '@/data/server';
import type { MySpot } from '@/data/vendor';
import { useMe } from './me';

type State = { owner: string | null; spot: MySpot | null | undefined; loading: boolean };

/** Le spot du compte connecté, relu à chaque retour sur l'écran. `spot` indéfini : on ne sait pas. */
export function useMySpot() {
  const { me } = useMe();
  const owner = me.session;
  const [state, setState] = useState<State>({ owner: null, spot: undefined, loading: true });
  const [attempt, setAttempt] = useState(0);

  useFocusEffect(
    useCallback(() => {
      if (!owner) return;
      let alive = true;
      setState((s) => ({ owner, spot: s.owner === owner ? s.spot : undefined, loading: true }));
      void server().mySpot().then((spot) => {
        if (alive) setState({ owner, spot, loading: false });
      });
      return () => {
        alive = false;
      };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `attempt` relance la lecture à la demande.
    }, [owner, attempt]),
  );

  const current = state.owner === owner;
  return {
    spot: owner && current ? state.spot : undefined,
    loading: !!owner && (!current || state.loading),
    retry: () => setAttempt((n) => n + 1),
  };
}
