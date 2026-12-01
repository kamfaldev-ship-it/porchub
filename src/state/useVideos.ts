import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { server } from '@/data/server';
import type { VendorVideo } from '@/data/videos';
import { useMe } from './me';

type State = { owner: string | null; videos: VendorVideo[] | undefined; loading: boolean };

/** Les vidéos du compte, relues à chaque retour sur l'écran. `videos` indéfini : on ne sait pas. */
export function useVideos() {
  const { me } = useMe();
  const owner = me.session;
  const [state, setState] = useState<State>({ owner: null, videos: undefined, loading: true });
  const [attempt, setAttempt] = useState(0);

  useFocusEffect(
    useCallback(() => {
      if (!owner) return;
      let alive = true;
      setState((s) => ({ owner, videos: s.owner === owner ? s.videos : undefined, loading: true }));
      void server().videos().then((videos) => {
        if (alive) setState({ owner, videos, loading: false });
      });
      return () => {
        alive = false;
      };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `attempt` relance la lecture à la demande.
    }, [owner, attempt]),
  );

  const current = state.owner === owner;
  return {
    videos: owner && current ? state.videos : undefined,
    loading: !!owner && (!current || state.loading),
    reload: () => setAttempt((n) => n + 1),
    setVideos: (videos: VendorVideo[]) => setState((s) => ({ ...s, videos })),
  };
}
