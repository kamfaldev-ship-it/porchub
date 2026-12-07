/**
 * Page de téléchargement de PorcHub (Worker de fichiers statiques « porchub »), cible du QR code des flyers.
 * Tant que STORES est vide, elle annonce « Bientôt » ; quand les liens existent, les remplir ici et republier :
 * la page envoie alors directement chaque téléphone vers son store, et les flyers déjà imprimés restent bons.
 *   npm run deploy:telecharger          (construit et publie)
 *   node scripts/deploy-telecharger.mjs --build   (construit sans publier)
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';

const STORES = {
  ios: '', // ex. https://apps.apple.com/ci/app/porchub/id0000000000
  android: '', // ex. https://play.google.com/store/apps/details?id=…
};
const LEGAL_SITE = 'https://porchub-legal.kamfal.workers.dev';

const OUT = 'dist-telecharger';
const pret = Boolean(STORES.ios || STORES.android);
const bouton = (url, label, sous) =>
  url
    ? `<a class="store" href="${url}"><small>${sous}</small>${label}</a>`
    : `<span class="store bientot" aria-disabled="true"><small>Bientôt sur</small>${label}</span>`;

const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Télécharger PorcHub</title>
<meta name="description" content="PorcHub, le bon spot à porc près de toi à Abidjan : restaurants, rôtisseries, lounges, boucheries et traiteurs. Gratuit.">
<link rel="icon" href="/logo.png">
<style>
  @font-face { font-family: "Fredoka"; font-weight: 700; src: url("/fredoka.ttf"); font-display: swap; }
  :root { --creme:#F2E9D8; --blanc:#FBF7EF; --brun:#3A1A14; --doux:#6B4A3F; --orange:#F96A1B; --accent:#B2450B; }
  * { box-sizing: border-box; }
  body { margin:0; min-height:100dvh; background:var(--orange); color:var(--brun); font: 17px/1.5 ui-rounded, "SF Pro Rounded", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; display:flex; flex-direction:column; align-items:center; }
  main { width:100%; max-width:460px; padding:48px 24px 24px; text-align:center; flex:1; }
  .logo { width:132px; height:132px; border-radius:32px; box-shadow:0 18px 40px rgba(58,26,20,.25); }
  h1 { font-family:"Fredoka", ui-rounded, sans-serif; font-size:54px; line-height:1; letter-spacing:-1.5px; margin:22px 0 6px; }
  .accroche { font-family:"Fredoka", ui-rounded, sans-serif; font-size:24px; margin:0 0 26px; }
  .carte { background:var(--blanc); border-radius:28px; padding:22px; box-shadow:0 18px 40px rgba(58,26,20,.18); }
  .gratuit { display:inline-block; padding:4px 16px; border-radius:999px; background:var(--orange); color:var(--brun); font-weight:800; margin-bottom:14px; }
  .store { display:flex; flex-direction:column; align-items:center; justify-content:center; min-height:64px; margin:10px 0; border-radius:18px; background:var(--brun); color:var(--blanc); text-decoration:none; font-family:"Fredoka", ui-rounded, sans-serif; font-size:22px; line-height:1.1; }
  .store small { font: 600 13px/1.2 ui-rounded, system-ui, sans-serif; opacity:.8; }
  .bientot { background:transparent; color:var(--brun); border:2px dashed var(--doux); }
  .liste { text-align:left; margin:18px 4px 4px; padding:0; list-style:none; color:var(--doux); }
  .liste li { padding:6px 0 6px 30px; position:relative; }
  .liste li::before { content:""; position:absolute; left:4px; top:12px; width:12px; height:12px; border-radius:50%; background:var(--orange); }
  footer { padding:8px 16px 28px; font-size:14px; text-align:center; }
  footer a { color:var(--brun); font-weight:700; }
  a:focus-visible { outline:3px solid var(--brun); outline-offset:3px; }
</style>
</head>
<body>
<main>
<img class="logo" src="/logo.png" alt="Logo PorcHub">
<h1>PorcHub</h1>
<p class="accroche">Le bon spot à porc,<br>près de toi.</p>
<div class="carte">
  <span class="gratuit">Gratuit</span>
  ${bouton(STORES.ios, 'App Store', 'Télécharger sur l’')}
  ${bouton(STORES.android, 'Google Play', 'Disponible sur')}
  ${pret ? '' : '<p>L’application arrive très bientôt. Garde ce lien : c’est ici qu’elle se téléchargera.</p>'}
  <ul class="liste">
    <li>Les spots autour de toi, sur une carte</li>
    <li>Qui est ouvert maintenant</li>
    <li>Les prix, les plats et les avis</li>
    <li>L’itinéraire en un toucher</li>
  </ul>
</div>
</main>
<footer><a href="${LEGAL_SITE}/conditions">Conditions</a> · <a href="${LEGAL_SITE}/confidentialite">Confidentialité</a></footer>
${pret ? '<script src="/go.js"></script>' : ''}
</body>
</html>
`;

// Quand les liens existent : un téléphone qui scanne le QR part directement vers son store.
const go = `(function () {
  var ua = navigator.userAgent || '';
  var ios = ${JSON.stringify(STORES.ios)}, android = ${JSON.stringify(STORES.android)};
  if (ios && /iPhone|iPad|iPod/.test(ua)) location.replace(ios);
  else if (android && /Android/.test(ua)) location.replace(android);
})();
`;

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);
copyFileSync('assets/images/icon.png', `${OUT}/logo.png`);
copyFileSync('../video-v4/assets/fonts/Fredoka_700Bold.ttf', `${OUT}/fredoka.ttf`);
writeFileSync(`${OUT}/index.html`, html);
writeFileSync(`${OUT}/404.html`, html);
if (pret) writeFileSync(`${OUT}/go.js`, go);
writeFileSync(`${OUT}/_headers`, ['/*', '  X-Frame-Options: DENY', "  Content-Security-Policy: default-src 'self'; style-src 'unsafe-inline'; img-src 'self'; font-src 'self'; script-src 'self'; frame-ancestors 'none'", '  Referrer-Policy: no-referrer', '  X-Content-Type-Options: nosniff', ''].join('\n'));
console.log(`Page construite dans ${OUT}/ (${pret ? 'liens des stores' : 'annonce « Bientôt »'})`);

if (!process.argv.includes('--build')) {
  const r = spawnSync('npx', ['wrangler', 'deploy', '--config', 'wrangler.telecharger.jsonc'], { stdio: 'inherit' });
  process.exit(r.status ?? 1);
}
