/**
 * Fonction Supabase « compte » : création des comptes et connexion par numéro, sans code envoyé.
 * La logique est dans logique.ts ; ici, seulement le branchement sur Supabase (rôle service).
 *
 * Appel : POST /functions/v1/compte  { "action": "...", ... }  (en-tête Authorization facultatif selon l'action)
 * Secrets (Supabase › Edge Functions › Secrets), jamais dans le code :
 *   COMPTE_POIVRE      texte aléatoire long (au moins 32 caractères), fixé une fois pour toutes
 *   VERIFYWAY_API_KEY  clé d'API VerifyWay (code WhatsApp). Sans elle, l'envoi du code échoue : laisser
 *                      l'interrupteur `otp_inscription` éteint tant qu'elle n'est pas posée.
 * SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournis par Supabase.
 * Déploiement : supabase functions deploy compte --no-verify-jwt
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';
import { verifywayClient } from '../_shared/verifyway.ts';
import { type Deps, traiter } from './logique.ts';

const env = (name: string) => Deno.env.get(name) ?? '';
const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });

const verifyway = verifywayClient(env('VERIFYWAY_API_KEY'));

const lancer = async <T>(p: PromiseLike<{ data: T; error: unknown }>) => {
  const { data, error } = await p;
  if (error) throw error;
  return data;
};

const deps: Deps = {
  poivre: env('COMPTE_POIVRE'),
  maintenant: () => new Date(),
  aleatoire: (n) => crypto.getRandomValues(new Uint8Array(n)),
  compte: async (tel) => (await lancer(admin.rpc('compte_par_numero', { p_phone: tel }))) as string | null,
  async creer(tel, motDePasse, prenom) {
    const data = await lancer(admin.auth.admin.createUser({ phone: `+${tel}`, password: motDePasse, phone_confirm: true }));
    const id = data.user!.id;
    await lancer(admin.from('profiles').upsert({ id, display_name: prenom }));
    return id;
  },
  motDePasse: async (id, motDePasse) => { await lancer(admin.auth.admin.updateUserById(id, { password: motDePasse })); },
  lirePin: async (id) => await lancer(admin.from('codes_pin').select('empreinte, sel').eq('user_id', id).maybeSingle()),
  ecrirePin: async (id, empreinte, sel) => { await lancer(admin.from('codes_pin').upsert({ user_id: id, empreinte, sel, modifie: new Date().toISOString() })); },
  lireEssais: async (tel) => await lancer(admin.from('connexion_essais').select('echecs, bloque_jusqua').eq('phone', tel).maybeSingle()),
  ecrireEssais: async (tel, e) => { await lancer(admin.from('connexion_essais').upsert({ phone: tel, ...e })); },
  lireRecup: async (tel) => await lancer(admin.from('codes_recuperation').select('empreinte, expire, essais').eq('phone', tel).maybeSingle()),
  ecrireRecup: async (tel, r) => { await lancer(admin.from('codes_recuperation').upsert({ phone: tel, ...r, cree: new Date().toISOString() })); },
  essaiRecup: async (tel, essais) => { await lancer(admin.from('codes_recuperation').update({ essais }).eq('phone', tel)); },
  effacerRecup: async (tel) => { await lancer(admin.from('codes_recuperation').delete().eq('phone', tel)); },
  async utilisateur(jeton) {
    const { data, error } = await admin.auth.getUser(jeton);
    if (error || !data.user) return null;
    return { id: data.user.id, phone225: data.user.phone || null };
  },
  role: async (id) => ((await lancer(admin.from('admins').select('role').eq('user_id', id).maybeSingle())) as { role: string } | null)?.role ?? null,
  async telephone(id) {
    const { data, error } = await admin.auth.admin.getUserById(id);
    return error ? null : data.user?.phone || null;
  },
  journal: async (adminId, action, cible, detail) => {
    await lancer(admin.from('admin_log').insert({ admin_id: adminId, action, target_type: 'user', target_id: cible, detail }));
  },
  otpActif: async () => ((await lancer(admin.from('server_flags').select('enabled').eq('key', 'otp_inscription').maybeSingle())) as { enabled: boolean } | null)?.enabled === true,
  lireOtp: async (tel) => await lancer(admin.from('codes_otp').select('empreinte, expire, essais, envoye, envois, fenetre').eq('phone', tel).maybeSingle()),
  ecrireOtp: async (tel, o) => { await lancer(admin.from('codes_otp').upsert({ phone: tel, ...o })); },
  effacerOtp: async (tel) => { await lancer(admin.from('codes_otp').delete().eq('phone', tel)); },
  async envoyerOtp(tel, code) {
    // Clé d'idempotence : un envoi rejoué dans la même minute ne part qu'une fois chez VerifyWay.
    const envoi = await verifyway.send(tel, code, `porchub-${tel}-${Math.floor(Date.now() / 60_000)}`);
    if (!envoi.ok) console.error('compte otp', envoi.raison, envoi.message); // visible dans les journaux de la fonction, sans le code
    return envoi;
  },
  marquerVerifie: async (id, tel) => { await lancer(admin.from('profiles').update({ phone_verified: true, verified_phone: `+${tel}` }).eq('id', id)); },
};

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return json(405, { ok: false, erreur: 'METHODE' });
  if (deps.poivre.length < 32) return json(500, { ok: false, erreur: 'CONFIGURATION' });
  let corps: Record<string, unknown>;
  try {
    corps = await req.json();
  } catch {
    return json(400, { ok: false, erreur: 'DONNEES' });
  }
  const jeton = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') || null;
  try {
    const r = await traiter(String(corps.action ?? ''), corps, jeton, deps);
    return json(r.status, r.body);
  } catch (e) {
    console.error('compte', corps.action, e);
    return json(500, { ok: false, erreur: 'SERVEUR' });
  }
});
