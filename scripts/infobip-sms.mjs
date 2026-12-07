/**
 * Essai d'Infobip depuis l'ordinateur. La clé est lue dans ~/.config/porchub/infobip.key (hors du projet, droits 600).
 * L'adresse du compte (xxxx.api.infobip.com), facultative : ~/.config/porchub/infobip.url
 *
 *   node scripts/infobip-sms.mjs solde                 crédit restant (n'envoie rien)
 *   node scripts/infobip-sms.mjs envoyer 07XXXXXXXX    UN SMS d'essai (consomme du crédit)
 *   node scripts/infobip-sms.mjs whatsapp 07XXXXXXXX   UN code d'essai par WhatsApp (expéditeur : ~/.config/porchub/infobip.whatsapp)
 */
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { infobipClient } from '../supabase/functions/_shared/infobip.ts';
import { recipient, smsText } from '../supabase/functions/_shared/orange.ts';

const read = async (name) => (await readFile(`${homedir()}/.config/porchub/${name}`, 'utf8').catch(() => '')).trim();
const key = await read('infobip.key');
if (!key) throw new Error('Fichier ~/.config/porchub/infobip.key absent ou vide.');
const infobip = infobipClient(key, await read('infobip.url'), await read('infobip.sender'));
const [action, number] = process.argv.slice(2);

if (action === 'solde') {
  const { balance, currency } = await infobip.balance();
  console.log(`Clé acceptée par Infobip. Crédit : ${balance} ${currency}`);
} else if (action === 'envoyer') {
  const to = recipient(`225${(number ?? '').replace(/\D/g, '')}`);
  if (!to) throw new Error('Donne un numéro ivoirien à 10 chiffres, par exemple 0700000000.');
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const sent = await infobip.send(to, smsText(code));
  console.log(sent.ok ? `SMS accepté par Infobip pour ${to} (code d'essai ${code}). Vérifie sur le téléphone.` : sent.message);
} else if (action === 'whatsapp') {
  const to = recipient(`225${(number ?? '').replace(/\D/g, '')}`);
  if (!to) throw new Error('Donne un numéro ivoirien à 10 chiffres, par exemple 0700000000.');
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const sent = await infobip.whatsapp(to, code, await read('infobip.whatsapp'));
  console.log(sent.ok ? `WhatsApp accepté par Infobip pour ${to} (code d'essai ${code}). Vérifie sur le téléphone.` : sent.message);
} else {
  console.log('Usage : node scripts/infobip-sms.mjs solde | envoyer 07XXXXXXXX | whatsapp 07XXXXXXXX');
}
