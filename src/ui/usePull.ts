import { useCallback, useState } from 'react';
import { haptic } from './motion';

/** « Tirer pour rafraîchir » : l'état et l'action à donner à un `RefreshControl` ou à une liste. */
export function usePull(refresh: () => Promise<void>) {
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    haptic.light();
    refresh().catch(() => {}).finally(() => setRefreshing(false));
  }, [refresh]);
  return { refreshing, onRefresh };
}
