/** L'espace vendeur, partagé entre ses écrans. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Result } from '@/auth/backend';
import { server } from '@/data/server';
import type { VendorSpace } from '@/data/space';
import type { VendorVideo } from '@/data/videos';
import { useMe } from './me';
import { useSpots } from './spots';

const SEEN_KEY = 'porchub.vendeur.vu.v1';

type Loaded = { owner: string | null; space: VendorSpace | null | undefined; videos: VendorVideo[]; loading: boolean };

type Value = Omit<Loaded, 'owner'> & {
  reload: () => Promise<void>;
  /** Envoie une modification, puis relit l'espace et la carte si elle a réussi. */
  save: (work: () => Promise<Result>) => Promise<Result>;
  /** Notifications lues jusqu'à ce moment. */
  seenAt: number;
  markSeen: (at: number) => void;
};
const Ctx = createContext<Value | null>(null);

const readSeen = async (): Promise<Record<string, number>> => {
  try {
    const raw = JSON.parse((await AsyncStorage.getItem(SEEN_KEY)) ?? '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
};

export function SpaceProvider({ children }: { children: ReactNode }) {
  const { me } = useMe();
  const owner = me.session;
  const { refresh } = useSpots();
  const [state, setState] = useState<Loaded>({ owner: null, space: undefined, videos: [], loading: true });
  const [seenAt, setSeenAt] = useState(0);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    if (!owner) return;
    const turn = ++latest.current;
    setState((s) => ({ owner, space: s.owner === owner ? s.space : undefined, videos: s.owner === owner ? s.videos : [], loading: true }));
    const [space, videos] = await Promise.all([server().vendorSpace(), server().videos()]);
    // Une lecture plus récente (ou un autre compte) a pris le relais.
    if (turn !== latest.current) return;
    // Après un échec, on garde ce qu'on avait déjà : la saisie en cours ne disparaît pas.
    setState((s) => ({ owner, space: space === undefined && s.owner === owner ? s.space : space, videos: videos ?? (s.owner === owner ? s.videos : []), loading: false }));
  }, [owner]);

  useEffect(() => {
    if (owner) void readSeen().then((all) => setSeenAt(Number(all[owner]) || 0));
  }, [owner]);

  const save = useCallback(async (work: () => Promise<Result>) => {
    const result = await work();
    if (result.ok) await Promise.all([reload(), refresh()]);
    return result;
  }, [reload, refresh]);

  const markSeen = useCallback((at: number) => {
    if (!owner) return;
    setSeenAt((old) => Math.max(old, at));
    void readSeen().then((all) => AsyncStorage.setItem(SEEN_KEY, JSON.stringify({ ...all, [owner]: Math.max(Number(all[owner]) || 0, at) })).catch(() => {}));
  }, [owner]);

  const mine = !!owner && state.owner === owner;
  return (
    <Ctx.Provider value={{ space: mine ? state.space : undefined, videos: mine ? state.videos : [], loading: !mine || state.loading, reload, save, seenAt, markSeen }}>
      {children}
    </Ctx.Provider>
  );
}

export function useSpaceState() {
  const value = useContext(Ctx);
  if (!value) throw new Error('SpaceProvider manquant');
  return value;
}
