/** Session de l'administration : compte connecté, rôle, éléments à traiter et alertes du navigateur. */
import type { SupabaseClient } from '@supabase/supabase-js';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { alertsAllowed, showAlert } from '@/lib/alerts';
import { AdminApi, adminApi, AdminMe, Alerts, Todo } from './api';

type Status = 'loading' | 'signedOut' | 'refused' | 'ready' | 'error';

type Value = {
  status: Status;
  me: AdminMe | null;
  api: AdminApi;
  /** Durée de la dernière réponse du serveur, en millisecondes ; `null` si elle a échoué. */
  latency: number | null;
  /** Relit le rôle et les compteurs (après une action). */
  refresh: () => Promise<void>;
  setAlerts: (alerts: Alerts) => void;
  signOut: () => Promise<void>;
};

const Ctx = createContext<Value | null>(null);
const POLL = 60000;

/** Alertes pour ce qui vient d'arriver depuis la lecture précédente. */
export function newArrivals(before: Todo | undefined, after: Todo, alerts: Alerts) {
  if (!before) return [];
  const out: { title: string; body: string; path: string }[] = [];
  const more = (k: keyof Todo) => after[k] - before[k];
  if (alerts.spots && more('spots') > 0) out.push({ title: 'Nouveau restaurant à valider', body: `${after.spots} en attente`, path: '/admin/restaurants?statut=pending' });
  if (alerts.videos && more('videos') > 0) out.push({ title: 'Vidéo à modérer', body: `${after.videos} en attente`, path: '/admin/contenus?onglet=videos' });
  if (alerts.reports && more('reports') > 0) out.push({ title: 'Signalement reçu', body: `${after.reports} à traiter`, path: '/admin/contenus?onglet=signalements' });
  return out;
}

export function AdminProvider({ client, children }: { client: SupabaseClient; children: ReactNode }) {
  const api = useMemo(() => adminApi(client), [client]);
  // Résultat de la dernière lecture, pour le compte qui l'a demandée.
  const [state, setState] = useState<{ user: string | null; status: Status; me: AdminMe | null }>({ user: null, status: 'loading', me: null });
  const [latency, setLatency] = useState<number | null>(null);
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const last = useRef<AdminMe | null>(null);

  useEffect(() => {
    let alive = true;
    client.auth.getSession().then(({ data }) => alive && setUserId(data.session?.user.id ?? null));
    const { data } = client.auth.onAuthStateChange((_event, session) => setUserId(session?.user.id ?? null));
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, [client]);

  const load = useCallback(async (user: string) => {
    const started = Date.now();
    try {
      const found = await api.me();
      setLatency(Date.now() - started);
      if (!found) {
        last.current = null;
        setState({ user, status: 'refused', me: null });
        return;
      }
      const previous = last.current;
      last.current = found;
      setState({ user, status: 'ready', me: found });
      if (previous?.id === found.id && (await alertsAllowed())) {
        for (const a of newArrivals(previous.todo, found.todo, found.alerts)) showAlert(a.title, a.body, { path: a.path }).catch(() => {});
      }
    } catch {
      setLatency(null);
      // Déjà connecté : on garde l'écran et on réessaiera ; sinon, écran d'erreur.
      setState((s) => (s.user === user && s.status === 'ready' ? s : { user, status: 'error', me: null }));
    }
  }, [api]);

  useEffect(() => {
    if (!userId) return;
    const first = setTimeout(() => void load(userId), 0);
    const timer = setInterval(() => void load(userId), POLL);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [userId, load]);

  const status: Status = userId === undefined ? 'loading' : userId === null ? 'signedOut' : state.user === userId ? state.status : 'loading';
  const me = status === 'ready' ? state.me : null;
  const refresh = useCallback(async () => {
    if (userId) await load(userId);
  }, [userId, load]);
  const setAlerts = useCallback((alerts: Alerts) => setState((s) => (s.me ? { ...s, me: { ...s.me, alerts } } : s)), []);
  const signOut = useCallback(async () => {
    await client.auth.signOut({ scope: 'local' }).catch(() => {});
  }, [client]);

  return <Ctx.Provider value={{ status, me, api, latency, refresh, setAlerts, signOut }}>{children}</Ctx.Provider>;
}

export function useAdmin() {
  const value = useContext(Ctx);
  if (!value) throw new Error('AdminProvider manquant');
  return value;
}

/**
 * Lecture d'une page : données, erreur, chargement, relecture, heure de la réponse.
 * `subject` nomme ce qui est lu (« restaurant-12 ») : il change, la lecture recommence.
 */
export function useLoad<T>(load: () => Promise<T>, subject: string) {
  const [tick, setTick] = useState(0);
  // Un jeton par demande : une réponse ne compte que pour la demande en cours.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const token = useMemo(() => ({}), [subject, tick]);
  const [state, setState] = useState<{ subject: string; token: object; data?: T; error?: { message: string; code: string }; at: number } | null>(null);
  useEffect(() => {
    let alive = true;
    load().then(
      (data) => alive && setState({ subject, token, data, at: Date.now() }),
      (error: { message?: string; code?: string }) => alive && setState({ subject, token, error: { message: error.message ?? 'Erreur', code: error.code ?? 'INCONNUE' }, at: Date.now() }),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  const current = state?.token === token;
  return {
    // Pendant une relecture, les données précédentes restent affichées ; jamais celles d'une autre page.
    data: state?.subject === subject ? state.data : undefined,
    error: current ? state?.error : undefined,
    loading: !current,
    at: state?.at ?? 0,
    reload,
  };
}
