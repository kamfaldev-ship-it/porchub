/**
 * Codes par Infobip : WhatsApp (≈ 0,006 $ vers la Côte d'Ivoire) ou SMS (≈ 0,13 $). Sans dépendance, comme orange.ts.
 * WhatsApp : modèle « authentication » approuvé par Meta (texte + bouton « Copier le code »), en français.
 * Clé API : en-tête « App <clé> ». Adresse : celle du compte (xxxx.api.infobip.com), api.infobip.com sinon.
 * Compte d'essai : n'envoie qu'au numéro vérifié du compte.
 */
import type { Sent } from './orange.ts';

const base = (url: string) => `https://${(url || 'api.infobip.com').replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;

/** Accepté = 200 et pas « REJECTED » (numéro refusé, pas de crédit, expéditeur interdit…). */
async function accepted(res: Response, what: string): Promise<Sent> {
  const data = (await res.json().catch(() => ({}))) as any;
  const status = data?.messages?.[0]?.status;
  if (res.ok && status && status.groupName !== 'REJECTED') return { ok: true };
  const why = status ? `${status.groupName} ${status.name} ${status.description ?? ''}` : JSON.stringify(data?.requestError ?? data).slice(0, 300);
  return { ok: false, message: `Infobip a refusé l'envoi ${what} (${res.status}). ${why}`.trim() };
}

export function infobipClient(apiKey: string, baseUrl = '', sender = '', request: typeof fetch = fetch) {
  const headers = { Authorization: `App ${apiKey.trim()}`, 'Content-Type': 'application/json', Accept: 'application/json' };
  return {
    async send(to: string, message: string): Promise<Sent> {
      if (!apiKey) return { ok: false, message: 'Infobip n’est pas configuré.' };
      const res = await request(`${base(baseUrl)}/sms/2/text/advanced`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          messages: [{ destinations: [{ to: to.replace(/\D/g, '') }], ...(sender ? { from: sender } : {}), text: message }],
        }),
      });
      return accepted(res, 'SMS');
    },
    /** Code par WhatsApp, avec le modèle d'authentification de l'expéditeur `from`. */
    async whatsapp(to: string, code: string, from: string, template = 'authentication', language = 'fr'): Promise<Sent> {
      if (!apiKey || !from) return { ok: false, message: 'WhatsApp Infobip n’est pas configuré.' };
      const res = await request(`${base(baseUrl)}/whatsapp/1/message/template`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          messages: [{
            from: from.replace(/\D/g, ''),
            to: to.replace(/\D/g, ''),
            content: { templateName: template, language, templateData: { body: { placeholders: [code] }, buttons: [{ type: 'URL', parameter: code }] } },
          }],
        }),
      });
      return accepted(res, 'WhatsApp');
    },
    /** Crédit restant : { balance, currency }. */
    async balance(): Promise<{ balance: number; currency: string }> {
      const res = await request(`${base(baseUrl)}/account/1/balance`, { headers });
      if (!res.ok) throw new Error(`Infobip refuse la clé (${res.status}).`);
      return res.json();
    },
  };
}
