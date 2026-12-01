import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { server } from '@/data/server';
import { Spot, SPOTS } from '@/data/spots';

const KEY = 'porchub.spots.v1';

export function parseCache(raw: string | null): Spot[] | null {
  try {
    const list = JSON.parse(raw ?? 'null');
    return Array.isArray(list) && list.length && list.every((s) => s?.id && Array.isArray(s.hours) && Array.isArray(s.dishes)) ? list : null;
  } catch {
    return null;
  }
}

type Value = { spots: Spot[]; refresh: () => Promise<void> };
const Ctx = createContext<Value | null>(null);

/**
 * Les spots du serveur, gardés sur le téléphone pour le prochain lancement.
 * Tant qu'aucun n'est disponible, les spots d'essai intégrés s'affichent (à retirer avant la publication).
 */
export function SpotsProvider({ children }: { children: ReactNode }) {
  const [spots, setSpots] = useState(SPOTS);

  const refresh = useCallback(async () => {
    const list = await server().spots();
    if (!list?.length) return;
    setSpots(list);
    AsyncStorage.setItem(KEY, JSON.stringify(list)).catch(() => {});
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        const saved = server().online ? parseCache(raw) : null;
        if (saved) setSpots(saved);
      })
      .catch(() => {})
      .finally(() => { void refresh(); });
  }, [refresh]);

  return <Ctx.Provider value={{ spots, refresh }}>{children}</Ctx.Provider>;
}

export function useSpots() {
  const value = useContext(Ctx);
  if (!value) throw new Error('SpotsProvider manquant');
  return value;
}

export const useSpot = (id: string | undefined) => useSpots().spots.find((s) => s.id === id);
