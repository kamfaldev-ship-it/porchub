/**
 * Secret du téléphone, pour les comptes clients : 43 caractères aléatoires créés une fois, gardés sur ce téléphone
 * (au même endroit que la session Supabase). C'est le mot de passe du compte, mais personne ne le voit ni ne le tape :
 * la personne reste connectée et n'a rien à retenir. Sur un autre téléphone, l'équipe donne un code de récupération.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getRandomBytes } from 'expo-crypto';

const KEY = 'porchub.secret-telephone';

const b64url = (bytes: Uint8Array) => {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    const chars = i + 2 < bytes.length ? 4 : i + 1 < bytes.length ? 3 : 2;
    for (let c = 0; c < chars; c++) out += abc[(n >> (18 - 6 * c)) & 63];
  }
  return out;
};

export const isSecret = (s: unknown): s is string => typeof s === 'string' && /^[A-Za-z0-9_-]{32,128}$/.test(s);

/** Lit le secret de ce téléphone, ou le crée. */
export async function deviceSecret(): Promise<string> {
  const saved = await AsyncStorage.getItem(KEY).catch(() => null);
  if (isSecret(saved)) return saved;
  const fresh = b64url(getRandomBytes(32));
  await AsyncStorage.setItem(KEY, fresh);
  return fresh;
}
