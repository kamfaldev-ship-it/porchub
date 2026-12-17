import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { EMPTY_DRAFT, parseDraft, SpotDraft } from '@/data/vendor';
import { useMe } from './me';

const KEY = 'porchub.vendeur.v1';

/** `adding` : le brouillon est un spot de plus, pas la correction du spot actif. */
type Saved = { owner: string | null; draft: SpotDraft; adding: boolean };
const NOTHING: Saved = { owner: null, draft: EMPTY_DRAFT, adding: false };

export function parseSaved(raw: string | null): Saved {
  try {
    const p = JSON.parse(raw ?? 'null');
    return typeof p?.owner === 'string' ? { owner: p.owner, draft: parseDraft(p.draft), adding: p.adding === true } : NOTHING;
  } catch {
    return NOTHING;
  }
}

type Value = {
  draft: SpotDraft;
  /** Le brouillon ajoute un spot au compte. */
  adding: boolean;
  ready: boolean;
  change: (next: (draft: SpotDraft) => SpotDraft) => void;
  /** Commence une saisie : la correction du spot actif (`false`) ou un nouveau spot (`true`). */
  begin: (draft: SpotDraft, adding: boolean) => void;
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
      const same = current.owner === owner;
      const value = { owner, draft: next(same ? current.draft : EMPTY_DRAFT), adding: same && current.adding };
      AsyncStorage.setItem(KEY, JSON.stringify(value)).catch(() => {});
      return value;
    });
  }, [owner]);

  const begin = useCallback((draft: SpotDraft, adding: boolean) => {
    if (!owner) return;
    const value = { owner, draft, adding };
    setSaved(value);
    AsyncStorage.setItem(KEY, JSON.stringify(value)).catch(() => {});
  }, [owner]);

  const clear = useCallback(() => {
    setSaved(NOTHING);
    AsyncStorage.removeItem(KEY).catch(() => {});
  }, []);

  const mine = !!owner && saved.owner === owner;
  const draft = mine ? saved.draft : EMPTY_DRAFT;
  return <Ctx.Provider value={{ draft, adding: mine && saved.adding, ready, change, begin, clear }}>{children}</Ctx.Provider>;
}

export function useVendor() {
  const value = useContext(Ctx);
  if (!value) throw new Error('VendorProvider manquant');
  return value;
}
