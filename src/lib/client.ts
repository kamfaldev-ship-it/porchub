import type { SupabaseClient } from '@supabase/supabase-js';
import { readConfig } from './config';
import { makeClient } from './supabase';

let client: SupabaseClient | null | undefined;

/** Un seul client pour toute l'application ; `null` en mode test. */
export function getClient() {
  if (client === undefined) {
    const config = readConfig();
    client = config ? makeClient(config) : null;
  }
  return client;
}
