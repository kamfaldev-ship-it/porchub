import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import type { Offer } from '@/data/offers';
import { server } from '@/data/server';

/** Offres du jour en cours, relues à chaque retour sur l'écran. Rien ne s'affiche si le serveur ne répond pas. */
export function useOffers(now: number) {
  const [all, setAll] = useState<Offer[]>([]);
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      void server().offers().then((list) => { if (alive && list) setAll(list); });
      return () => { alive = false; };
    }, []),
  );
  const offers = all.filter((o) => o.endsAt > now);
  const bySpot = new Map(offers.map((o) => [o.spotId, o] as const));
  return { offers, bySpot };
}
