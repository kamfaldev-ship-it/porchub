import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { EMPTY_ME, Me, parseMe } from '@/data/me';

const KEY = 'porchub.moi.v1';

type Value = {
  me: Me;
  ready: boolean;
  apply: (change: (current: Me) => Me) => void;
};
const Ctx = createContext<Value | null>(null);

export function MeProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState(EMPTY_ME);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => setMe(parseMe(raw)))
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  const apply = useCallback((change: (current: Me) => Me) => {
    setMe((current) => {
      const next = change(current);
      if (next !== current) AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  return <Ctx.Provider value={{ me, ready, apply }}>{children}</Ctx.Provider>;
}

export function useMe() {
  const value = useContext(Ctx);
  if (!value) throw new Error('MeProvider manquant');
  return value;
}
