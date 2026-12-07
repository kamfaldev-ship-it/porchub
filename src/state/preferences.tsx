import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';

export const COMMUNES = ['Cocody', 'Yopougon', 'Marcory', 'Plateau', 'Treichville', 'Abobo', 'Koumassi', 'Port-Bouët', 'Attécoubé', 'Adjamé', 'Anyama', 'Bingerville', 'Songon'] as const;
export type Commune = (typeof COMMUNES)[number];

export type Preferences = { commune: Commune; onboarded: boolean };
const DEFAULTS: Preferences = { commune: 'Cocody', onboarded: false };
const KEY = 'porchub.preferences.v1';

type Value = Preferences & { ready: boolean; update: (patch: Partial<Preferences>) => void };
const Ctx = createContext<Value | null>(null);

export function parsePreferences(raw: string | null): Preferences {
  if (!raw) return DEFAULTS;
  try {
    const p = JSON.parse(raw);
    return {
      commune: COMMUNES.includes(p?.commune) ? p.commune : DEFAULTS.commune,
      onboarded: p?.onboarded === true,
    };
  } catch {
    return DEFAULTS;
  }
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState(DEFAULTS);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => setPrefs(parsePreferences(raw)))
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  const update = useCallback((patch: Partial<Preferences>) => {
    setPrefs((current) => {
      const next = { ...current, ...patch };
      AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  return <Ctx.Provider value={{ ...prefs, ready, update }}>{children}</Ctx.Provider>;
}

export function usePreferences() {
  const value = useContext(Ctx);
  if (!value) throw new Error('PreferencesProvider manquant');
  return value;
}
