import { getClient } from '@/lib/client';
import { localRemote, Remote, supabaseRemote } from './remote';

let current: Remote | null = null;

export function server(): Remote {
  if (!current) {
    const client = getClient();
    current = client ? supabaseRemote(client) : localRemote;
  }
  return current;
}
