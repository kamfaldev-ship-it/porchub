import { router } from 'expo-router';
import type { Tab } from '@/ui/Tabbar';

const TAB_PATHS = { Carte: '/accueil', Liste: '/liste', Favoris: '/favoris', Profil: '/profil' } as const;
export type TabPath = (typeof TAB_PATHS)[Tab];

/** Change de section principale sans empiler les écrans. */
export function goTo(path: TabPath) {
  if (router.canDismiss()) router.dismissAll();
  router.replace(path);
}

export function openTab(tab: Tab, current: Tab) {
  if (tab !== current) goTo(TAB_PATHS[tab]);
}

export const back = (fallback: TabPath = '/accueil') => (router.canGoBack() ? router.back() : router.replace(fallback));
