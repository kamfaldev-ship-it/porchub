/** Les alertes du compte connecté : réglage, vérification régulière et ouverture du bon écran. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Href, router } from 'expo-router';
import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { AlertTarget, Memory, newAlerts, parseSettings, parseTarget, Snapshot } from '@/data/alerts';
import { server } from '@/data/server';
import { alertsAllowed, alertsOnByDefault, alertsSupported, askAlerts, onAlertOpened, showAlert } from '@/lib/alerts';
import { registerPush, unregisterPush } from '@/lib/push';
import { useMe } from './me';
import { usePreferences } from './preferences';
import { useSpots } from './spots';

export const CHECK_MS = 60000;
/** En mode léger, on économise les données. */
export const CHECK_LITE_MS = 180000;
const MAX_REVIEWED = 10;
const key = (owner: string) => `porchub.alertes.v1.${owner}`;
const favKey = (owner: string) => `porchub.alertes.favoris.v1.${owner}`;

/** iOS ne repose la question qu'une fois : après un refus, il faut passer par les réglages du téléphone. */
export const BLOCKED = 'Les notifications sont bloquées pour cette application. Autorise-les dans les réglages du téléphone, puis réessaie.';
const FAILED = 'L’alerte n’a pas pu être affichée sur ce téléphone.';

type Value = {
  supported: boolean;
  on: boolean;
  busy: boolean;
  /** `true` : les alertes arrivent même application fermée (notifications push). */
  push: boolean;
  /** Nouveautés et indisponibilités de mes favoris (réglage, activé par défaut). */
  favs: boolean;
  setFavs: (next: boolean) => Promise<void>;
  problem: string | null;
  setOn: (next: boolean) => Promise<void>;
  sendTest: () => Promise<void>;
};
const Ctx = createContext<Value | null>(null);

export const targetHref = ({ kind, id }: AlertTarget): Href =>
  kind === 'spot' ? '/vendeur/mon-spot'
    : kind === 'video' ? { pathname: '/vendeur/video/statut', params: { id } }
      : kind === 'reviews' ? '/vendeur/gestion/avis'
        : kind === 'reply' ? { pathname: '/spot/[id]', params: { id } }
          : '/profil';

const read = async (owner: string) => parseSettings(await AsyncStorage.getItem(key(owner)).catch(() => null));
const write = (owner: string, settings: { on: boolean; memory: Memory }) => AsyncStorage.setItem(key(owner), JSON.stringify(settings)).catch(() => {});

async function snapshot(owner: string, spotName: (id: string) => string): Promise<Snapshot> {
  const [spot, reviewed] = await Promise.all([server().mySpot(), server().myReviews(owner)]);
  const recent = reviewed && [...reviewed].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_REVIEWED);
  const [videos, space, replies] = await Promise.all([
    spot ? server().videos() : spot === null ? [] : undefined,
    spot?.published ? server().vendorSpace() : undefined,
    recent ? server().myReplies(recent.map((r) => r.spotId)) : undefined,
  ]);
  return { spot, videos, reviews: space?.reviews, replies: replies?.map((r) => ({ ...r, spotName: spotName(r.spotId) })) };
}

export function AlertsProvider({ children }: { children: ReactNode }) {
  const { me, ready } = useMe();
  const { commune: chosen, communeChosen } = usePreferences();
  // Tant que la commune n'est pas choisie, « Cocody » n'est qu'une valeur par défaut : on n'envoie aucune commune.
  const commune = communeChosen ? chosen : '';
  const [favsOn, setFavsOn] = useState<{ owner: string; on: boolean } | null>(null);
  const owner = ready ? me.session : null;
  const { spots, refresh } = useSpots();
  const [enabled, setEnabled] = useState<{ owner: string; on: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  // Ce téléphone est enregistré pour les notifications push : le serveur prévient, plus besoin de vérifier à la main.
  const [pushed, setPushed] = useState<string | null>(null);
  const [problem, setProblem] = useState<{ owner: string; text: string } | null>(null);
  const on = !!owner && enabled?.owner === owner && enabled.on;

  // Les noms des spots servent au texte des alertes, sans relancer la vérification quand ils changent.
  const names = useRef(spots);
  useEffect(() => {
    names.current = spots;
  }, [spots]);

  useEffect(() => {
    if (!owner) return;
    let alive = true;
    void (async () => {
      const raw = await AsyncStorage.getItem(key(owner)).catch(() => null);
      const saved = parseSettings(raw);
      // Jamais réglé sur ce compte : allumé d'office si le téléphone l'autorise déjà. Un « non » de la personne reste un non.
      const byDefault = raw === null && (await alertsOnByDefault().catch(() => false));
      if (byDefault) await write(owner, { on: true, memory: {} });
      // L'autorisation a pu être retirée dans les réglages du téléphone.
      const allowed = (saved.on || byDefault) && (await alertsAllowed().catch(() => false));
      // Le jeton du téléphone peut changer : on le ré-enregistre à chaque ouverture.
      const favs = (await AsyncStorage.getItem(favKey(owner)).catch(() => null)) !== 'off';
      const registered = allowed && (await registerPush({ commune, favs }));
      if (alive) {
        setEnabled({ owner, on: allowed });
        setFavsOn({ owner, on: favs });
        setPushed(registered ? owner : null);
      }
    })();
    return () => {
      alive = false;
    };
  }, [owner, commune]);

  useEffect(() => {
    if (!on || !owner || !server().online || pushed === owner) return;
    let alive = true;
    let running = false;
    const check = async () => {
      if (running || AppState.currentState === 'background' || AppState.currentState === 'inactive') return;
      running = true;
      try {
        const seen = await snapshot(owner, (id) => names.current.find((s) => s.id === id)?.name ?? 'Un vendeur');
        const saved = await read(owner);
        if (!alive || !saved.on) return;
        const { memory, alerts } = newAlerts(saved.memory, seen);
        for (const alert of alerts) await showAlert(alert.title, alert.body, alert.target);
        await write(owner, { on: true, memory });
        if (alerts.some((a) => a.target.kind === 'spot')) void refresh();
      } catch {
        // La prochaine vérification réessaiera.
      } finally {
        running = false;
      }
    };
    void check();
    const timer = setInterval(() => void check(), me.lite ? CHECK_LITE_MS : CHECK_MS);
    const back = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => {
      alive = false;
      clearInterval(timer);
      back.remove();
    };
  }, [on, owner, me.lite, refresh, pushed]);

  useEffect(() => {
    if (!ready || !alertsSupported()) return;
    return onAlertOpened((data) => {
      const target = parseTarget(data);
      if (target) router.push(targetHref(target));
    });
  }, [ready]);

  const sendTest = useCallback(async () => {
    if (!owner) return;
    setProblem(null);
    try {
      await showAlert('Alerte d’essai', 'Les alertes marchent sur ce téléphone.', { kind: 'summary', id: '' });
    } catch {
      setProblem({ owner, text: FAILED });
    }
  }, [owner]);

  const setOn = useCallback(async (next: boolean) => {
    if (!owner) return;
    setBusy(true);
    setProblem(null);
    try {
      if (next && !(await askAlerts())) return setProblem({ owner, text: BLOCKED });
      // Mémoire vidée : en réactivant, on repart d'aujourd'hui.
      await write(owner, { on: next, memory: {} });
      setEnabled({ owner, on: next });
      if (next) {
        const registered = await registerPush({ commune, favs: favsOn?.owner === owner ? favsOn.on : true });
        setPushed(registered ? owner : null);
        await showAlert('Alertes activées', registered ? 'On te préviendra même quand l’application est fermée.' : 'On te préviendra tant que l’application est ouverte.', { kind: 'summary', id: '' });
      } else {
        setPushed(null);
        await unregisterPush();
      }
    } catch {
      setProblem({ owner, text: FAILED });
    } finally {
      setBusy(false);
    }
  }, [owner, commune, favsOn]);

  const setFavs = useCallback(async (next: boolean) => {
    if (!owner) return;
    setFavsOn({ owner, on: next });
    await AsyncStorage.setItem(favKey(owner), next ? 'on' : 'off').catch(() => {});
    if (pushed === owner) await registerPush({ commune, favs: next });
  }, [owner, commune, pushed]);

  return (
    <Ctx.Provider value={{ supported: alertsSupported(), on, busy, push: !!owner && pushed === owner, favs: !owner || favsOn?.owner !== owner || favsOn.on, setFavs, problem: problem?.owner === owner ? problem.text : null, setOn, sendTest }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAlerts() {
  const value = useContext(Ctx);
  if (!value) throw new Error('AlertsProvider manquant');
  return value;
}
