/** Assemble maquette (haut) et application (bas). */
import { readFile, access } from 'node:fs/promises';
import { chromium } from 'playwright-core';
const [name = 'demarrage'] = process.argv.slice(2);
const SETS = {
  videos: [['v09', 'v09-guide'], ['v11', 'v11-verifier'], ['v12', 'v12-apercu'], ['v17', 'v17-galerie'], ['v31', 'v31-validation'], ['v32', 'v32-refusee']],
  gestion: [['v13', 'v13-avec-vue'], ['v14', 'v14-fiche'], ['v15', 'v15-horaires'], ['v16', 'v16-menu'], ['v18', 'v18-avec-reponse']],
  gestion2: [['v19', 'v19-reponse'], ['v20', 'v20-signaler'], ['v33', 'v33-compte'], ['v34', 'v34-notifications'], ['v35', 'v35-aide'], ['v36', 'v36-conditions']],
  vendeur: [['v01', 'v01-presentation'], ['v02', 'v02-numero'], ['v04', 'v04-infos'], ['v05', 'v05-horaires']],
  vendeur2: [['v06', 'v06-service'], ['v07', 'v07-prix'], ['v08', 'v08-carte']],
  avis: [['13', '13-avis'], ['14', '14-merci'], ['15', '15-favoris']],
  compte: [['16', '16-connexion'], ['16', '16-inscription'], ['18', '18-profil'], ['19', '19-mes-avis']],
  etats: [['21', '21-favoris-vide'], ['22', '22-hors-connexion'], ['23', '23-localisation'], ['24', '24-chargement'], ['25', '25-erreur']],
  demarrage: [['01', '01-splash'], ['02', '02-valeur'], ['03', '03-localisation'], ['04', '04-commune']],
  liste: [['09', '09-liste'], ['10', '10-filtres'], ['11', '11-recherche'], ['12', '12-resultats']],
  fiche: [['07', '07-fiche'], ['08', '08-infos']],
  carte: [['05', '05-carte-cocody'], ['05b', '05b-legende'], ['06', '06-fiche']],
};
const cols = SETS[name];
const img = async (f) => access(f).then(async () => `<img width="390" src="data:image/png;base64,${(await readFile(f)).toString('base64')}">`, () => '<div style="width:390px">absent</div>');
const row = async (fn) => (await Promise.all(cols.map(([a, b]) => img(fn(a, b))))).join('');
const html = `<body style="margin:0;padding:12px;background:#888;font:20px sans-serif"><p>MAQUETTE</p><div style="display:flex;gap:16px">${await row((a) => `e2e/captures/maquette-${a}.png`)}</div><p>APPLICATION (web)</p><div style="display:flex;gap:16px">${await row((a, b) => `e2e/captures/standard-${b}.png`)}</div>`;
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: cols.length * 406 + 8, height: 800 } });
await page.setContent(html);
await page.screenshot({ path: `e2e/captures/comparaison-${name}.png`, fullPage: true });
await browser.close();
