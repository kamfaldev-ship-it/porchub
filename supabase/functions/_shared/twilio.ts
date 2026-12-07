/**
 * Envoi d'un SMS par Twilio (API Messages). Sans dépendance, comme orange.ts.
 * `from` : un numéro Twilio (+1…), un nom d'expéditeur, ou un « Messaging Service » (MG…).
 */
import type { Sent } from './orange.ts';

export function twilioClient(accountSid: string, authToken: string, from: string, request: typeof fetch = fetch) {
  return {
    async send(to: string, message: string): Promise<Sent> {
      if (!accountSid || !authToken || !from) return { ok: false, message: 'Twilio n’est pas configuré.' };
      const form = new URLSearchParams({ To: to.replace(/^tel:/, ''), Body: message });
      form.set(/^MG/.test(from) ? 'MessagingServiceSid' : 'From', from);
      const res = await request(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
        method: 'POST',
        headers: { Authorization: `Basic ${btoa(`${accountSid}:${authToken}`)}`, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
      });
      if (res.status === 201) return { ok: true };
      const detail = (await res.text().catch(() => '')).slice(0, 300);
      return { ok: false, message: `Twilio a refusé l'envoi (${res.status}). ${detail}`.trim() };
    },
  };
}
