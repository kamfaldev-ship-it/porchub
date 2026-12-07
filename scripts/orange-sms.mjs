/**
 * Essai des identifiants Orange (API SMS Côte d'Ivoire), depuis l'ordinateur.
 * L'en-tête « Basic … » est lu dans ~/.config/porchub/orange-sms.auth (hors du projet, droits 600).
 *
 *   node scripts/orange-sms.mjs solde                 jeton + SMS restants (n'envoie rien)
 *   node scripts/orange-sms.mjs envoyer 07XXXXXXXX    envoie UN SMS d'essai à ce numéro (consomme 1 SMS)
 */
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { orangeClient, recipient, smsText } from '../supabase/functions/_shared/orange.ts';

const auth = (await readFile(`${homedir()}/.config/porchub/orange-sms.auth`, 'utf8').catch(() => '')).trim();
if (!auth) throw new Error('Fichier ~/.config/porchub/orange-sms.auth absent ou vide.');
const orange = orangeClient(auth);
const [action, number] = process.argv.slice(2);

if (action === 'solde') {
  await orange.accessToken();
  console.log('Identifiants acceptés par Orange.');
  console.log(JSON.stringify(await orange.balance(), null, 2));
} else if (action === 'envoyer') {
  const to = recipient(`225${(number ?? '').replace(/\D/g, '')}`);
  if (!to) throw new Error('Donne un numéro ivoirien à 10 chiffres, par exemple 0700000000.');
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const sent = await orange.send(to, smsText(code));
  console.log(sent.ok ? `SMS accepté par Orange pour ${to} (code d'essai ${code}). Vérifie sur le téléphone.` : sent.message);
} else {
  console.log('Usage : node scripts/orange-sms.mjs solde | envoyer 07XXXXXXXX');
}
