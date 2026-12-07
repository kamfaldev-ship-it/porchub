/**
 * Fonction Supabase « send-sms » : branchée sur le « Send SMS Hook » de Supabase Auth.
 * Supabase l'appelle à chaque code de connexion d'un vendeur (numéro) ; elle l'envoie sur WhatsApp par Infobip
 * (modèle « authentication » en français), ou par SMS si WhatsApp n'est pas configuré.
 * Les codes des clients partent par e-mail (SMTP de Supabase) et ne passent pas ici.
 *
 * Secrets (Supabase › Edge Functions › Secrets), jamais dans le code :
 *   SEND_SMS_HOOK_SECRET    « v1,whsec_… », donné par Supabase en activant le hook
 *   INFOBIP_API_KEY, INFOBIP_BASE_URL, INFOBIP_WHATSAPP_FROM (numéro WhatsApp PorcHub), INFOBIP_WHATSAPP_TEMPLATE (facultatif)
 *   SMS (si pas de WhatsApp) : voir ../_shared/sms.ts
 * SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournis par Supabase.
 */
import { Webhook } from 'https://esm.sh/standardwebhooks@1.0.0';
import { recipient, smsText } from '../_shared/orange.ts';
import { infobipClient } from '../_shared/infobip.ts';
import { smsSender } from '../_shared/sms.ts';

const env = (name: string) => Deno.env.get(name) ?? '';
const sms = smsSender(env);
const whatsappFrom = env('INFOBIP_WHATSAPP_FROM');
const infobip = env('INFOBIP_API_KEY') && whatsappFrom ? infobipClient(env('INFOBIP_API_KEY'), env('INFOBIP_BASE_URL')) : null;
/** Code sur WhatsApp si possible, sinon par SMS. */
const send = (to: string, otp: string) =>
  infobip ? infobip.whatsapp(to, otp, whatsappFrom, env('INFOBIP_WHATSAPP_TEMPLATE') || 'authentication') : sms(to, smsText(otp));

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const failure = (message: string, status = 500) => json(status, { error: { http_code: status, message } });

/** Au plus 5 codes par numéro et par 24 h (3 si SMS par Orange, sa règle) : voir la migration 20261204000000_sms.sql. */
async function allowed(phone: string) {
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  const res = await fetch(`${env('SUPABASE_URL')}/rest/v1/rpc/sms_autorise`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_phone: phone, p_max: infobip ? 5 : 3 }),
  });
  if (!res.ok) throw new Error(`quota illisible (${res.status})`);
  return (await res.json()) === true;
}

Deno.serve(async (req) => {
  const payload = await req.text();
  let data: { user: { phone?: string }; sms: { otp: string } };
  try {
    data = new Webhook(env('SEND_SMS_HOOK_SECRET').replace('v1,whsec_', '')).verify(payload, Object.fromEntries(req.headers)) as typeof data;
  } catch {
    return failure('Signature invalide.', 401);
  }

  const to = recipient(data.user.phone);
  if (!to) return failure('Seuls les numéros ivoiriens (+225) sont acceptés.', 400);
  try {
    if (!(await allowed(to))) return failure('Trop de codes demandés pour ce numéro aujourd’hui. Réessaie demain.', 400);
  } catch (error) {
    return failure(`Envoi impossible : ${(error as Error).message}`);
  }

  const sent = await send(to, data.sms.otp);
  if (!sent.ok) console.error('send-sms', sent.message); // visible dans les journaux de la fonction
  return sent.ok ? json(200, {}) : failure('Le code n’a pas pu partir.');
});
