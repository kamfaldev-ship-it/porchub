import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { EMPTY_DRAFT, parseDraft, SpotDraft } from '@/data/vendor';
import { useMe } from './me';

const KEY = 'porchub.vendeur.v1';

type Saved = { owner: string | null; draft: SpotDraft };
const NOTHING: Saved = { owner: null, draft: EMPTY_DRAFT };

export function parseSaved(raw: string | null): Saved {
  try {
    const p = JSON.parse(raw ?? 'null');
    return typeof p?.owner === 'string' ? { owner: p.owner, draft: parseDraft(p.draft) } : NOTHING;
  } catch {
    return NOTHING;
  }
}

type Value = {
  draft: SpotDraft;
  ready: boolean;
  change: (next: (draft: SpotDraft) => SpotDraft) => void;
  /** Efface le brouillon, une fois le spot envoyé. */
  clear: () => void;
};
const Ctx = createContext<Value | null>(null);

/** Le brouillon reste sur le téléphone : on peut fermer l'application et reprendre. Il appartient à un seul compte. */
export function VendorProvider({ children }: { children: ReactNode }) {
  const { me } = useMe();
  const [saved, setSaved] = useState(NOTHING);
  const [ready, setReady] = useState(false);
  const owner = me.session;

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => setSaved(parseSaved(raw)))
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  const change = useCallback((next: (draft: SpotDraft) => SpotDraft) => {
    if (!owner) return;
    setSaved((current) => {
      const value = { owner, draft: next(current.owner === owner ? current.draft : EMPTY_DRAFT) };
      AsyncStorage.setItem(KEY, JSON.stringify(value)).catch(() => {});
      return value;
    });
  }, [owner]);

  const clear = useCallback(() => {
    setSaved(NOTHING);
    AsyncStorage.removeItem(KEY).catch(() => {});
  }, []);

  const draft = owner && saved.owner === owner ? saved.draft : EMPTY_DRAFT;
  return <Ctx.Provider value={{ draft, ready, change, clear }}>{children}</Ctx.Provider>;
}

export function useVendor() {
  const value = useContext(Ctx);
  if (!value) throw new Error('VendorProvider manquant');
  return value;
}
