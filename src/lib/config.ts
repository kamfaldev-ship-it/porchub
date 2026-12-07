export type Config = { url: string; key: string };

/** Une clé secrète contourne tous les droits d'accès : elle ne doit jamais être dans l'application. */
export function isSecretKey(key: string) {
  if (key.startsWith('sb_secret_')) return true;
  try {
    const payload = key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(payload)).role === 'service_role';
  } catch {
    return false;
  }
}

/** `null` : Supabase n'est pas relié, l'application reste en mode test. */
export function parseConfig(url?: string, key?: string): Config | null {
  const u = url?.trim().replace(/\/+$/, '') ?? '';
  const k = key?.trim() ?? '';
  if (!u && !k) return null;
  if (isSecretKey(k)) throw new Error('Clé SECRÈTE Supabase détectée : utilise la clé publiable (sb_publishable_…) et régénère la clé secrète.');
  if (!/^https?:\/\/[^\s/]+$/.test(u) || !k) throw new Error('Réglages Supabase incomplets dans .env.local (voir .env.example).');
  return { url: u, key: k };
}

/** Vraie version (App Store, TestFlight) sans serveur relié : on refuse de fonctionner avec de fausses données. */
export const releaseWithoutServer = () => typeof __DEV__ !== 'undefined' && !__DEV__ && !readConfigSafe();
function readConfigSafe() {
  try {
    return readConfig();
  } catch {
    return null;
  }
}

// Écrites en toutes lettres : Expo ne remplace que ces expressions exactes.
export const readConfig = () => parseConfig(process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
