import { useEffect, useState } from 'react';
import { server } from '@/data/server';
import type { Spot } from '@/data/spots';
import type { Media } from '@/data/videos';

/** Vidéos publiées d'un vrai spot. `null` : en cours de chargement. Les spots d'essai n'en ont pas. `enabled: false` : rien n'est demandé au serveur. */
export function useMedia(spot: Spot, enabled = true) {
  const real = spot.isTest === false && enabled;
  const [state, setState] = useState<{ id: string; media: Media[] } | null>(null);
  useEffect(() => {
    if (!real) return;
    let alive = true;
    void server().media(spot.id).then((media) => alive && setState({ id: spot.id, media }));
    return () => {
      alive = false;
    };
  }, [spot.id, real]);
  if (!real) return [];
  return state?.id === spot.id ? state.media : null;
}
