import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { server } from '@/data/server';
import type { SpotSummary } from '@/data/vendor';
import { useMe } from './me';

type State = { owner: string | null; spots: SpotSummary[] | undefined; loading: boolean };

/** Les spots du compte connecté, relus à chaque retour sur l'écran. `spots` indéfini : on ne sait pas. */
export function useMySpots() {
  const { me } = useMe();
  const owner = me.session;
  const [state, setState] = useState<State>({ owner: null, spots: undefined, loading: true });
  const [attempt, setAttempt] = useState(0);

  useFocusEffect(
    useCallback(() => {
      if (!owner) return;
      let alive = true;
      setState((s) => ({ owner, spots: s.owner === owner ? s.spots : undefined, loading: true }));
      void server().mySpots().then((spots) => {
        // Un échec garde la liste déjà connue.
        if (alive) setState((s) => ({ owner, spots: spots ?? (s.owner === owner ? s.spots : undefined), loading: false }));
      });
      return () => {
        alive = false;
      };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `attempt` relance la lecture à la demande.
    }, [owner, attempt]),
  );

  const current = state.owner === owner;
  return {
    spots: owner && current ? state.spots : undefined,
    loading: !!owner && (!current || state.loading),
    retry: () => setAttempt((n) => n + 1),
  };
}
