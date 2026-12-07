/** Notifications push : logique pure (sans Deno ni réseau), partagée par la fonction `push` et par Jest. */

export const EXPO_URL = 'https://exp.host/--/api/v2/push/send';
/** Le service d'Expo accepte 100 messages par envoi au plus. */
export const BATCH = 100;

export type OutboxRow = { id: number; user_id: string; title: string; body: string; data: Record<string, unknown> };
export type TokenRow = { token: string; user_id: string };
export type Message = { to: string; title: string; body: string; data: Record<string, unknown>; sound: 'default'; channelId: 'porchub' };
export type Ticket = { status: 'ok' | 'error'; details?: { error?: string } };

export const isExpoToken = (token: string) => /^Expo(nent)?PushToken\[[\w-]+\]$/.test(token);

/** Un message par téléphone enregistré de la personne ; `rows[i]` garde la ligne d'origine pour la marquer envoyée. */
export function buildMessages(rows: OutboxRow[], tokens: TokenRow[]): { messages: Message[]; rowOf: number[] } {
  const messages: Message[] = [];
  const rowOf: number[] = [];
  for (const row of rows) {
    for (const t of tokens) {
      if (t.user_id !== row.user_id || !isExpoToken(t.token)) continue;
      messages.push({ to: t.token, title: row.title, body: row.body, data: row.data ?? {}, sound: 'default', channelId: 'porchub' });
      rowOf.push(row.id);
    }
  }
  return { messages, rowOf };
}

export function chunk<T>(items: T[], size = BATCH): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Téléphones à oublier : application désinstallée ou autorisation retirée (Expo répond `DeviceNotRegistered`). */
export function deadTokens(messages: Message[], tickets: Ticket[]): string[] {
  return messages.flatMap((m, i) => (tickets[i]?.status === 'error' && tickets[i]?.details?.error === 'DeviceNotRegistered' ? [m.to] : []));
}

/** Comparaison en temps constant du mot de passe d'appel. */
export function sameSecret(a: string, b: string) {
  if (!a || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
