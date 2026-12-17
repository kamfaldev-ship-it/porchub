/**
 * Envoi d'un SMS par l'API « SMS Côte d'Ivoire » d'Orange (developer.orange.com).
 * Sans dépendance : utilisé par la fonction Supabase `send-sms` (Deno), par les tests et par scripts/orange-sms.mjs.
 *
 * - Jeton : POST /oauth/v3/token avec l'en-tête « Basic » (client_id:client_secret), valable 1 h, réutilisé.
 * - Envoi : POST /smsmessaging/v1/outbound/tel%3A%2B2250000/requests, réponse 201 si accepté.
 * - Vers tous les opérateurs ivoiriens (Orange, MTN, Moov), 160 caractères au plus, 5 SMS par seconde.
 */
export const API = 'https://api.orange.com';
/** Numéro d'expéditeur imposé par Orange pour la Côte d'Ivoire. */
export const SENDER = 'tel:+2250000';
/** Nom d'expéditeur approuvé par Orange (écriture exacte, en majuscules) ; envoyé quand on n'en précise pas. */
export const SENDER_NAME = 'PORCHUB';

export type Sent = { ok: true } | { ok: false; message: string };

/** Texte du SMS : court, sans lien, et rappelle de ne pas donner le code. */
export const smsText = (otp: string) => `PorcHub : ton code est ${otp}. Ne le donne à personne.`;

/** `+2250700000001` ou `2250700000001` → `tel:+2250700000001` ; `null` pour un numéro non ivoirien. */
export function recipient(phone: string | undefined): string | null {
  const digits = (phone ?? '').replace(/\D/g, '');
  return /^2250\d{9}$/.test(digits) ? `tel:+${digits}` : null;
}

/** L'en-tête copié depuis « My apps » commence déjà par « Basic » ; on l'ajoute sinon. */
export const basicHeader = (value: string) => (/^Basic /.test(value.trim()) ? value.trim() : `Basic ${value.trim()}`);

export function orangeClient(authorization: string, request: typeof fetch = fetch, now: () => number = Date.now) {
  let token: { value: string; until: number } | null = null;

  async function accessToken(renew: boolean) {
    if (!renew && token && token.until > now()) return token.value;
    const res = await request(`${API}/oauth/v3/token`, {
      method: 'POST',
      headers: { Authorization: basicHeader(authorization), 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: 'grant_type=client_credentials',
    });
    if (!res.ok) throw new Error(`Orange refuse les identifiants (${res.status}).`);
    const data = (await res.json()) as { access_token: string; expires_in: string | number };
    // Une minute de marge pour ne jamais envoyer un jeton qui expire en route.
    token = { value: data.access_token, until: now() + (Number(data.expires_in) - 60) * 1000 };
    return token.value;
  }

  return {
    accessToken: () => accessToken(false),

    /** `senderName` : `PORCHUB` par défaut (approuvé par Orange) ; une chaîne vide envoie sans nom. */
    async send(to: string, message: string, senderName: string = SENDER_NAME): Promise<Sent> {
      const body = JSON.stringify({
        outboundSMSMessageRequest: {
          address: to,
          senderAddress: SENDER,
          ...(senderName ? { senderName } : {}),
          outboundSMSTextMessage: { message },
        },
      });
      for (const renew of [false, true]) {
        let bearer: string;
        try {
          bearer = await accessToken(renew);
        } catch (error) {
          return { ok: false, message: (error as Error).message };
        }
        const res = await request(`${API}/smsmessaging/v1/outbound/${encodeURIComponent(SENDER)}/requests`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${bearer}`, 'Content-Type': 'application/json' },
          body,
        });
        if (res.status === 201) return { ok: true };
        // Jeton expiré ou révoqué : on en redemande un, une seule fois.
        if (res.status === 401 && !renew) continue;
        const detail = (await res.text().catch(() => '')).slice(0, 300);
        return { ok: false, message: `Orange a refusé l'envoi (${res.status}). ${detail}`.trim() };
      }
      return { ok: false, message: 'Orange a refusé l’envoi.' };
    },

    /** SMS restants (GET /sms/admin/v1/contracts?country=CIV). */
    async balance(): Promise<unknown> {
      const res = await request(`${API}/sms/admin/v1/contracts?country=CIV`, { headers: { Authorization: `Bearer ${await accessToken(false)}` } });
      if (!res.ok) throw new Error(`Solde illisible (${res.status}).`);
      return res.json();
    },
  };
}
