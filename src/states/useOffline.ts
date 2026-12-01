import * as Network from 'expo-network';
import { useCallback, useEffect, useState } from 'react';

/** Tant que le téléphone ne dit pas le contraire, on considère qu'il y a du réseau. */
export const isOffline = (s: Network.NetworkState) => s.isConnected === false || s.isInternetReachable === false;

export function useOffline() {
  const [offline, setOffline] = useState(false);

  /** Relit l'état du réseau ; renvoie `true` s'il manque toujours. */
  const check = useCallback(async () => {
    try {
      const next = isOffline(await Network.getNetworkStateAsync());
      setOffline(next);
      return next;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    let alive = true;
    Network.getNetworkStateAsync().then((s) => alive && setOffline(isOffline(s))).catch(() => {});
    const subscription = Network.addNetworkStateListener((s) => setOffline(isOffline(s)));
    return () => {
      alive = false;
      subscription.remove();
    };
  }, []);

  return { offline, check };
}
