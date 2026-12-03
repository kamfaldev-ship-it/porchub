/**
 * Publie les pages légales publiques (Worker de fichiers statiques « porchub-legal »).
 * Même texte que l'application : src/data/legal.ts. `--build` : construit sans publier.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { CONDITIONS, CONFIDENTIALITE, LEGAL } from '../src/data/legal.ts';

const OUT = 'dist-legal';
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const linkify = (s) => esc(s).replace(LEGAL.email, `<a href="mailto:${LEGAL.email}">${LEGAL.email}</a>`);
const NAV = [['/', 'Accueil'], ['/conditions', 'Conditions'], ['/confidentialite', 'Confidentialité'], ['/suppression-compte', 'Supprimer son compte']];

const page = (path, title, intro, sections) => `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · PorcHub</title>
<meta name="description" content="${esc(intro)}">
<link rel="icon" href="/logo.png">
<style>
  :root { --creme:#FCF9F3; --brun:#3A1A14; --doux:#6B4A3F; --orange:#F96A1B; --fonce:#C24D0C; --blanc:#fff; --sable:#EFE6D8; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--creme); color:var(--brun); font: 17px/1.6 ui-rounded, "SF Pro Rounded", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  header, nav { max-width:760px; margin:0 auto; padding-left:clamp(16px,5vw,48px); padding-right:clamp(16px,5vw,48px); }
  header { display:flex; align-items:center; gap:14px; padding-top:20px; padding-bottom:12px; }
  header img { width:52px; height:52px; border-radius:14px; }
  header strong { font-size:24px; }
  nav { display:flex; flex-wrap:wrap; gap:8px; padding-bottom:8px; }
  nav a { padding:8px 14px; border-radius:999px; background:var(--blanc); color:var(--brun); text-decoration:none; font-weight:600; font-size:15px; border:2px solid transparent; }
  nav a[aria-current] { border-color:var(--orange); }
  main { max-width:760px; margin:0 auto; padding:16px clamp(16px,5vw,48px) 48px; }
  h1 { font-size:clamp(30px,6vw,42px); line-height:1.15; margin:16px 0 8px; }
  .intro { color:var(--doux); margin:0 0 24px; }
  section { background:var(--blanc); border-radius:24px; padding:18px 22px; margin:0 0 12px; }
  h2 { font-size:20px; margin:0 0 4px; }
  p { margin:0; color:var(--doux); }
  a { color:var(--fonce); }
  footer { text-align:center; color:var(--doux); font-size:14px; padding:0 16px 32px; }
  :focus-visible { outline:3px solid var(--orange); outline-offset:2px; }
</style>
</head>
<body>
<header><img src="/logo.png" alt=""><strong>PorcHub</strong></header>
<nav aria-label="Pages">${NAV.map(([href, label]) => `<a href="${href}"${href === path ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>
<main>
<h1>${esc(title)}</h1>
<p class="intro">${linkify(intro)}</p>
${sections.map((s) => `<section><h2>${s.href ? `<a href="${s.href}">${esc(s.heading)}</a>` : esc(s.heading)}</h2><p>${linkify(s.body)}</p></section>`).join('\n')}
</main>
<footer>PorcHub · ${esc(LEGAL.editors)} · ${esc(LEGAL.place)} · <a href="mailto:${LEGAL.email}">${LEGAL.email}</a><br>Mise à jour : ${esc(LEGAL.updated)}</footer>
</body>
</html>
`;

const DELETION = [
  { heading: 'Depuis l’application', body: 'Ouvre PorcHub, va dans Profil, puis touche « Supprimer mon compte » et confirme. La suppression est immédiate.' },
  { heading: 'Sans l’application', body: `Écris à ${LEGAL.email} avec le numéro de téléphone de ton compte, en objet « Suppression de compte ». Nous vérifions que la demande vient bien de toi, puis ton compte est supprimé sous 7 jours.` },
  { heading: 'Ce qui est effacé', body: 'Ton compte (numéro, mot de passe, prénom), tes avis, tes listes de favoris, tes blocages et, si tu es vendeur, ton établissement et ses vidéos.' },
  { heading: 'Ce qui est gardé', body: 'Les signalements que tu as envoyés sont gardés pour la modération, sans aucun lien avec toi. Les compteurs anonymes des établissements (vues, appels) ne contiennent aucune donnée sur toi.' },
];

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);
copyFileSync('assets/images/icon.png', `${OUT}/logo.png`);
writeFileSync(`${OUT}/index.html`, page('/', 'PorcHub', `Le porc à Abidjan : restaurants, rôtisseries, lounges, boucheries-charcuteries et traiteurs. Une application gratuite éditée par ${LEGAL.editors}.`, [
  { href: '/conditions', heading: 'Conditions d’utilisation', body: 'Les règles de PorcHub : comptes, avis, établissements, modération.' },
  { href: '/confidentialite', heading: 'Politique de confidentialité', body: 'Les données que nous gardons, pourquoi, combien de temps, et tes droits.' },
  { href: '/suppression-compte', heading: 'Supprimer son compte', body: 'Depuis l’application ou par e-mail.' },
  { heading: 'Contact', body: `Une question : ${LEGAL.email}` },
]));
writeFileSync(`${OUT}/conditions.html`, page('/conditions', 'Conditions d’utilisation', 'Les règles d’utilisation de l’application PorcHub.', CONDITIONS));
writeFileSync(`${OUT}/confidentialite.html`, page('/confidentialite', 'Politique de confidentialité', 'Comment PorcHub traite tes données personnelles.', CONFIDENTIALITE));
writeFileSync(`${OUT}/suppression-compte.html`, page('/suppression-compte', 'Supprimer son compte PorcHub', 'Tu peux supprimer ton compte et tes données à tout moment.', DELETION));
writeFileSync(`${OUT}/404.html`, page('', 'Page introuvable', 'Cette page n’existe pas.', [{ heading: 'Retour', body: 'Utilise le menu ci-dessus.' }]));
writeFileSync(`${OUT}/_headers`, ['/*', '  X-Frame-Options: DENY', "  Content-Security-Policy: default-src 'self'; style-src 'unsafe-inline'; img-src 'self'; frame-ancestors 'none'", '  Referrer-Policy: no-referrer', '  X-Content-Type-Options: nosniff', ''].join('\n'));
console.log(`Pages construites dans ${OUT}/`);

if (!process.argv.includes('--build')) {
  const r = spawnSync('npx', ['wrangler', 'deploy', '--config', 'wrangler.legal.jsonc'], { stdio: 'inherit' });
  process.exit(r.status ?? 1);
}
