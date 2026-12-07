import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useState } from 'react';
import { avatarStore, MAX_AVATAR_BYTES } from '@/lib/avatarStore';
import { getClient } from '@/lib/client';
import { useMe } from './me';

const KEY = 'porchub.photo.v1';

export type Avatar = {
  /** Adresse de la photo, ou `null` : on montre les initiales. */
  uri: string | null;
  busy: boolean;
  error: string | null;
  /** Ouvre la photothèque ; envoie la photo choisie. */
  choose: () => Promise<void>;
  remove: () => Promise<void>;
};

/**
 * Photo de profil de la personne connectée (client ou vendeur : c'est le même compte).
 * Avec un serveur, elle y est gardée (dossier privé) ; sans serveur (développement), elle reste sur le téléphone.
 */
export function useAvatar(): Avatar {
  const { me } = useMe();
  const account = me.session;
  const [uri, setUri] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!account) return;
    let alive = true;
    const client = getClient();
    (async () => {
      if (client) {
        const url = await avatarStore(client).url().catch(() => null);
        if (alive) setUri(url);
      } else {
        const raw = await AsyncStorage.getItem(KEY).catch(() => null);
        const saved = raw ? (JSON.parse(raw) as { account?: string; uri?: string }) : null;
        if (alive) setUri(saved?.account === account && saved.uri ? saved.uri : null);
      }
    })();
    return () => {
      alive = false;
    };
  }, [account]);

  const choose = useCallback(async () => {
    if (!account || busy) return;
    setError(null);
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.5, exif: false });
    const asset = result.canceled ? undefined : result.assets?.[0];
    if (!asset) return;
    setBusy(true);
    try {
      const client = getClient();
      if (client) {
        const bytes = await (await fetch(asset.uri)).arrayBuffer();
        if (bytes.byteLength > MAX_AVATAR_BYTES) return setError('Cette photo est trop lourde (2 Mo maximum).');
        const failed = await avatarStore(client).upload(bytes, 'image/jpeg');
        if (failed) return setError('La photo n’a pas pu être envoyée. Réessaie dans un instant.');
      } else {
        await AsyncStorage.setItem(KEY, JSON.stringify({ account, uri: asset.uri }));
      }
      setUri(asset.uri);
    } catch {
      setError('La photo n’a pas pu être envoyée. Vérifie ta connexion.');
    } finally {
      setBusy(false);
    }
  }, [account, busy]);

  const remove = useCallback(async () => {
    if (!account || busy) return;
    setError(null);
    setBusy(true);
    try {
      const client = getClient();
      if (client) {
        if (await avatarStore(client).remove()) return setError('La photo n’a pas pu être retirée. Réessaie.');
      } else {
        await AsyncStorage.removeItem(KEY);
      }
      setUri(null);
    } catch {
      setError('La photo n’a pas pu être retirée. Vérifie ta connexion.');
    } finally {
      setBusy(false);
    }
  }, [account, busy]);

  return { uri, busy, error, choose, remove };
}
