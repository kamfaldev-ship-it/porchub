import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { Criteria, LatLng, NO_CRITERIA, normalize } from '@/data/logic';
import { COMMUNE_CENTERS } from '@/data/spots';
import { usePreferences } from './preferences';

const KEY = 'porchub.recherches.v1';
const MAX_RECENTS = 5;

export function parseRecents(raw: string | null): string[] {
  try {
    const list = JSON.parse(raw ?? '[]');
    return Array.isArray(list) ? list.filter((x) => typeof x === 'string').slice(0, MAX_RECENTS) : [];
  } catch {
    return [];
  }
}

type Value = {
  /** Critères communs à la carte, à la liste et aux filtres. */
  criteria: Criteria;
  setCriteria: (next: Criteria) => void;
  position: LatLng | null;
  /** `null` : on revient à la commune choisie. */
  setPosition: (p: LatLng | null) => void;
  recents: string[];
  remember: (query: string) => void;
  clearRecents: () => void;
};
const Ctx = createContext<Value | null>(null);

export function SearchProvider({ children }: { children: ReactNode }) {
  const [criteria, setCriteria] = useState(NO_CRITERIA);
  const [position, setPosition] = useState<LatLng | null>(null);
  const [recents, setRecents] = useState<string[]>([]);

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((raw) => setRecents(parseRecents(raw))).catch(() => {});
  }, []);

  const remember = useCallback((query: string) => {
    const q = query.trim();
    if (!q) return;
    setRecents((list) => {
      const next = [q, ...list.filter((x) => normalize(x) !== normalize(q))].slice(0, MAX_RECENTS);
      AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const clearRecents = useCallback(() => {
    setRecents([]);
    AsyncStorage.removeItem(KEY).catch(() => {});
  }, []);

  return <Ctx.Provider value={{ criteria, setCriteria, position, setPosition, recents, remember, clearRecents }}>{children}</Ctx.Provider>;
}

export function useSearch() {
  const value = useContext(Ctx);
  if (!value) throw new Error('SearchProvider manquant');
  return value;
}

/** Point de départ des distances : la position si elle est connue, sinon la commune choisie. */
export function useOrigin() {
  const { commune } = usePreferences();
  return useSearch().position ?? COMMUNE_CENTERS[commune];
}
