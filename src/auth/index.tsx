import { useEffect } from 'react';
import { signIn, signOut } from '@/data/me';
import { getClient } from '@/lib/client';
import { useMe } from '@/state/me';
import { AuthBackend, localBackend, supabaseBackend } from './backend';

let current: AuthBackend | null = null;

export function auth(): AuthBackend {
  if (!current) {
    const client = getClient();
    current = client ? supabaseBackend(client) : localBackend;
  }
  return current;
}

/** Garde la session affichée par l'application alignée sur celle du serveur. */
export function AuthSync() {
  const { ready, apply } = useMe();
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    const stop = auth().watch((phone) => {
      apply((m) => (m.session === phone ? m : phone ? signIn(m, phone) : signOut(m)));
      if (!phone) return;
      setTimeout(async () => {
        const name = await auth().loadName();
        if (alive && name) apply((m) => (m.names[phone] === name ? m : { ...m, names: { ...m.names, [phone]: name } }));
      }, 0);
    });
    return () => {
      alive = false;
      stop();
    };
  }, [ready, apply]);
  return null;
}
