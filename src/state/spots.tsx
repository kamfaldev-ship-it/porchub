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
 * Avec un serveur, on n'affiche jamais les spots d'essai intégrés : une liste vide du serveur
 * (tous les spots retirés ou suspendus) vide aussi la carte et le cache du téléphone.
 * Les spots d'essai ne servent que sans serveur (développement hors ligne).
 */
export function SpotsProvider({ children }: { children: ReactNode }) {
  const [spots, setSpots] = useState<Spot[]>(() => (server().online ? [] : SPOTS));

  const refresh = useCallback(async () => {
    const list = await server().spots();
    if (!list) return; // le serveur ne répond pas : on garde ce qu'on a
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
