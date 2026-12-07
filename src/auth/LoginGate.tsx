import { router, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { useMe } from '@/state/me';

/**
 * Pages ouvertes sans compte : tout le reste demande d'être connecté (décision du 5 décembre 2026).
 * L'espace vendeur et l'admin ont leur propre connexion (numéro + code à 4 chiffres) : chaque écran s'en charge.
 */
export function isPublicPath(path: string) {
  return ['/', '/connexion', '/recuperation', '/conditions', '/confidentialite'].includes(path) || /^\/(vendeur|admin)(\/|$)/.test(path);
}

/** Sans compte, l'application renvoie vers la connexion : on ne voit même pas la carte. */
export function LoginGate() {
  const { me, ready } = useMe();
  const path = usePathname();
  const out = ready && !me.session && !isPublicPath(path);
  useEffect(() => {
    // On garde la page demandée : après la connexion, on y retourne.
    if (out) router.replace({ pathname: '/connexion', params: { suite: path } });
  }, [out, path]);
  return null;
}
