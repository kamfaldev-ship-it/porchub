/**
 * Publie l'administration sur Cloudflare (Worker de fichiers statiques « porchub-admin »).
 * Export web avec .env.local (adresse et clé PUBLIABLE de Supabase), sans l'aperçu des états.
 * Les droits restent vérifiés par le serveur Supabase : la page seule n'ouvre aucun accès.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const OUT = 'dist-admin';
const run = (cmd, args, env = process.env) => {
  const r = spawnSync(cmd, args, { stdio: 'inherit', env });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

if (!existsSync('.env.local')) {
  console.error('Arrêt : .env.local manquant (adresse et clé publiable de Supabase).');
  process.exit(1);
}
const env = { ...process.env, NODE_ENV: 'production' };
delete env.EXPO_PUBLIC_APERCU;
run('npx', ['expo', 'export', '-p', 'web', '--clear', '--output-dir', OUT], env);

// Garde-fous : jamais de clé secrète, jamais l'adresse du faux serveur du robot.
for (const file of readdirSync(`${OUT}/_expo/static/js/web`)) {
  const js = readFileSync(`${OUT}/_expo/static/js/web/${file}`, 'utf8');
  // Une vraie clé, pas le nom cité par la bibliothèque Supabase pour la refuser.
  const jwtSecret = (js.match(/eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+/g) ?? []).some((t) => {
    try { return JSON.parse(Buffer.from(t.split('.')[1], 'base64url')).role === 'service_role'; } catch { return false; }
  });
  if (/sb_secret_[\w-]{10,}/.test(js) || jwtSecret) { console.error(`Arrêt : clé secrète trouvée dans ${file}`); process.exit(1); }
  if (/127\.0\.0\.1:54999|sb_publishable_robot/.test(js)) { console.error(`Arrêt : export du robot dans ${file}`); process.exit(1); }
}

// L'adresse du site ouvre l'administration ; les autres routes restent servies par index.html.
writeFileSync(`${OUT}/_redirects`, '/ /admin 302\n');
writeFileSync(
  `${OUT}/_headers`,
  ['/*', '  X-Robots-Tag: noindex, nofollow', '  X-Frame-Options: DENY', "  Content-Security-Policy: frame-ancestors 'none'", '  Referrer-Policy: no-referrer', '  X-Content-Type-Options: nosniff', ''].join('\n'),
);

// Cloudflare Pages fait désormais partie de Workers : un Worker de fichiers statiques (wrangler.admin.jsonc).
run('npx', ['wrangler', 'deploy', '--config', 'wrangler.admin.jsonc']);
