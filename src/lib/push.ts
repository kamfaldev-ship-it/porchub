/** Notifications push : enregistre ce téléphone auprès d'Expo (jeton) et de notre serveur. Aucune fonction ne lève d'erreur. */
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { getClient } from './client';

const projectId = () => (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? Constants.easConfig?.projectId;

async function deviceToken(): Promise<string | null> {
  const id = projectId();
  if (!id) return null;
  try {
    return (await Notifications.getExpoPushTokenAsync({ projectId: id })).data;
  } catch {
    // Simulateur, Expo Go sur Android, réseau : on reste sur les alertes locales.
    return null;
  }
}

/** `true` : ce téléphone recevra les notifications même application fermée. À appeler une fois l'autorisation accordée. */
export async function registerPush(options: { commune?: string; favs?: boolean } = {}): Promise<boolean> {
  const client = getClient();
  if (!client) return false;
  const token = await deviceToken();
  if (!token) return false;
  try {
    const { error } = await client.rpc('register_push_token', { p_token: token, p_platform: Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : '', p_commune: options.commune ?? '', p_favs: options.favs ?? true });
    return !error;
  } catch {
    return false;
  }
}

/** À appeler AVANT la déconnexion, tant que la session est ouverte : ce téléphone ne reçoit plus rien pour ce compte. */
export async function unregisterPush(): Promise<void> {
  const client = getClient();
  if (!client) return;
  const token = await deviceToken();
  if (!token) return;
  await client.rpc('unregister_push_token', { p_token: token }).then(() => undefined, () => undefined);
}
