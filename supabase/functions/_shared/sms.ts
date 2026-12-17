/**
 * Choix du fournisseur de SMS, par le secret SMS_PROVIDER : « infobip », « twilio » (par défaut) ou « orange ».
 * Changer de fournisseur = changer ce secret, sans toucher à l'application.
 *   Infobip : INFOBIP_API_KEY, INFOBIP_BASE_URL (adresse du compte), INFOBIP_SENDER (facultatif)
 *   Twilio : TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM
 *   Orange : ORANGE_AUTH, ORANGE_SENDER_NAME (facultatif ; PORCHUB par défaut)
 */
import { infobipClient } from './infobip.ts';
import { orangeClient, type Sent } from './orange.ts';
import { twilioClient } from './twilio.ts';

export type Send = (to: string, message: string) => Promise<Sent>;

export function smsSender(env: (name: string) => string, request: typeof fetch = fetch): Send {
  if (env('SMS_PROVIDER') === 'infobip') {
    const infobip = infobipClient(env('INFOBIP_API_KEY'), env('INFOBIP_BASE_URL'), env('INFOBIP_SENDER'), request);
    return (to, message) => infobip.send(to, message);
  }
  if (env('SMS_PROVIDER') === 'orange') {
    const orange = orangeClient(env('ORANGE_AUTH'), request);
    return (to, message) => orange.send(to, message, env('ORANGE_SENDER_NAME') || undefined);
  }
  const twilio = twilioClient(env('TWILIO_ACCOUNT_SID'), env('TWILIO_AUTH_TOKEN'), env('TWILIO_FROM'), request);
  return (to, message) => twilio.send(to, message);
}

/** Code à 6 chiffres tiré au hasard de façon sûre. */
export function newCode(random: () => number = () => crypto.getRandomValues(new Uint32Array(1))[0]) {
  return String(random() % 1_000_000).padStart(6, '0');
}
