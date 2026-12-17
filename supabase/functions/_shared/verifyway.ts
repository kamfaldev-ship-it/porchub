/**
 * Envoi d'un code par WhatsApp avec VerifyWay (https://verifyway.com), sans dépendance : utilisé par la fonction
 * Supabase `compte` (Deno) et par les tests.
 *
 * - Envoi : POST https://api.verifyway.com/api/v1, en-tête « Authorization: Bearer <clé> ».
 *   Corps : { recipient: "+225…", type: "otp", code: "123456", channel: "whatsapp", fallback: "no", lang: "fr" }.
 * - VerifyWay ne fait que livrer le code : c'est PorcHub qui le crée et le vérifie (table codes_otp).
 * - Réponse 200 + status « success » = message accepté (pas forcément déjà livré).
 * - Le texte du message est le modèle de Meta de VerifyWay : on ne peut pas le personnaliser.
 * - Un même numéro ne reçoit pas deux codes en moins de 30 secondes (refus 400 « Only 1 OTP allowed in 30 seconds »).
 */
export const API = 'https://api.verifyway.com/api/v1';

/** `attendre` : trop tôt pour ce numéro. `solde` : crédit épuisé. `limite` : trop de demandes. */
export type EnvoiOtp = { ok: true } | { ok: false; raison: 'attendre' | 'solde' | 'limite' | 'echec'; message: string };

/** `2250700000001` ou `0700000001` (avec le préfixe 225 déjà ajouté) → `+2250700000001` ; `null` si ce n'est pas un numéro ivoirien. */
export function e164(phone225: string | undefined): string | null {
  const digits = (phone225 ?? '').replace(/\D/g, '');
  return /^2250\d{9}$/.test(digits) ? `+${digits}` : null;
}

export function verifywayClient(apiKey: string, request: typeof fetch = fetch) {
  return {
    /** `cle` : clé d'idempotence (1 à 128 caractères) ; le même envoi rejoué ne part qu'une fois. */
    async send(phone225: string, code: string, cle?: string): Promise<EnvoiOtp> {
      const to = e164(phone225);
      if (!apiKey) return { ok: false, raison: 'echec', message: 'VerifyWay n’est pas configuré (VERIFYWAY_API_KEY).' };
      if (!to) return { ok: false, raison: 'echec', message: 'Seuls les numéros ivoiriens (+225) sont acceptés.' };
      let res: Response;
      try {
        res = await request(API, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            Accept: 'application/json',
            'Content-Type': 'application/json',
            ...(cle ? { 'Idempotency-Key': cle.slice(0, 128) } : {}),
          },
          body: JSON.stringify({ recipient: to, type: 'otp', code, channel: 'whatsapp', fallback: 'no', lang: 'fr' }),
          signal: AbortSignal.timeout(10_000),
        });
      } catch (error) {
        return { ok: false, raison: 'echec', message: `VerifyWay injoignable (${(error as Error).message}).` };
      }
      const text = await res.text().catch(() => '');
      let body: { status?: string; message?: string } = {};
      try {
        body = JSON.parse(text);
      } catch {
        /* réponse non JSON : on garde le texte brut dans le message */
      }
      if (res.status === 200 && body.status === 'success') return { ok: true };
      const message = `VerifyWay a refusé l’envoi (${res.status}). ${body.message ?? text.slice(0, 200)}`.trim();
      if (/only 1 otp allowed/i.test(body.message ?? '')) return { ok: false, raison: 'attendre', message };
      if (/no balance|top ?up/i.test(body.message ?? '')) return { ok: false, raison: 'solde', message };
      if (res.status === 429) return { ok: false, raison: 'limite', message };
      return { ok: false, raison: 'echec', message };
    },
  };
}
