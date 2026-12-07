/**
 * Fonction Supabase « push » : envoie les notifications en attente (table `push_outbox`) par le service d'Expo.
 * Réveillée par un déclencheur de la base (pg_net) avec l'en-tête `x-push-secret` ; elle vide toute la file à chaque réveil,
 * donc une ligne restée en attente part au réveil suivant.
 *
 * Secrets (Supabase › Edge Functions › Secrets), jamais dans le code :
 *   PUSH_SECRET         mot de passe d'appel, le même que `push_settings.secret` en base
 *   EXPO_ACCESS_TOKEN   facultatif : seulement si « Enhanced Security » est activé chez Expo
 * SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournis par Supabase.
 */
import { BATCH, buildMessages, chunk, deadTokens, EXPO_URL, type OutboxRow, sameSecret, type Ticket, type TokenRow } from '../_shared/push.ts';

const env = (name: string) => Deno.env.get(name) ?? '';
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const rest = (path: string, init: RequestInit = {}) => {
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  return fetch(`${env('SUPABASE_URL')}/rest/v1/${path}`, { ...init, headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) } });
};

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'POST seulement' });
  if (!sameSecret(req.headers.get('x-push-secret') ?? '', env('PUSH_SECRET'))) return json(401, { error: 'non autorisé' });

  const queue = await rest('push_outbox?sent_at=is.null&order=id.asc&limit=200&select=id,user_id,title,body,data');
  if (!queue.ok) return json(500, { error: `file illisible (${queue.status})` });
  const rows = (await queue.json()) as OutboxRow[];
  if (!rows.length) return json(200, { sent: 0 });

  const users = [...new Set(rows.map((r) => r.user_id))];
  const found = await rest(`push_tokens?user_id=in.(${users.join(',')})&select=token,user_id`);
  if (!found.ok) return json(500, { error: `jetons illisibles (${found.status})` });
  const { messages, rowOf } = buildMessages(rows, (await found.json()) as TokenRow[]);

  const dead: string[] = [];
  let failed = false;
  const delivered = new Set<number>();
  for (const [n, part] of chunk(messages, BATCH).entries()) {
    try {
      const res = await fetch(EXPO_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(env('EXPO_ACCESS_TOKEN') ? { Authorization: `Bearer ${env('EXPO_ACCESS_TOKEN')}` } : {}) },
        body: JSON.stringify(part),
      });
      if (!res.ok) { failed = true; continue; }
      const tickets = ((await res.json()) as { data?: Ticket[] }).data ?? [];
      dead.push(...deadTokens(part, tickets));
      for (let i = 0; i < part.length; i++) delivered.add(rowOf[n * BATCH + i]);
    } catch {
      failed = true; // réseau : ces lignes restent en file pour le prochain réveil
    }
  }

  // Les lignes sans aucun téléphone valide sont closes aussi ; celles dont l'envoi a échoué restent en file.
  const withMessages = new Set(rowOf);
  const done = rows.map((r) => r.id).filter((id) => delivered.has(id) || !withMessages.has(id));
  if (done.length) await rest(`push_outbox?id=in.(${done.join(',')})`, { method: 'PATCH', body: JSON.stringify({ sent_at: new Date().toISOString() }) });
  if (dead.length) await rest(`push_tokens?token=in.(${dead.map((t) => `"${t}"`).join(',')})`, { method: 'DELETE' });
  return json(failed ? 502 : 200, { sent: delivered.size, closed: done.length, forgotten: dead.length });
});
