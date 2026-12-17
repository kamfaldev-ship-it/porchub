/**
 * Site public de PorcHub (Worker de fichiers statiques « porchub-site ») : accueil, application, vendeurs, localisation,
 * FAQ, contact, téléchargement et pages légales. Les textes légaux viennent de src/data/legal.ts (même source que l'app).
 * Images, police et logo : dossier landing/. Sortie : dist-site/.
 *   npm run deploy:site                    (construit et publie)
 *   node scripts/deploy-site.mjs --build   (construit sans publier)
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { CONDITIONS, CONFIDENTIALITE, LEGAL } from '../src/data/legal.ts';

const OUT = 'dist-site';
const SITE = 'https://porchub-site.kamfal.workers.dev';
const STORES = {
  ios: 'https://apps.apple.com/ci/app/porchub/id6843984889',
  android: '', // vide : « Bientôt sur Google Play ». Mettre le lien Play Store ici une fois l'app publiée.
};
const COMMUNES = ['Cocody', 'Yopougon', 'Marcory', 'Plateau', 'Treichville', 'Abobo', 'Koumassi', 'Port-Bouët', 'Attécoubé', 'Adjamé', 'Anyama', 'Bingerville', 'Songon'];
const TYPES = [
  ['Restaurant', 'Une table, un menu, des plats de porc à partager ou à emporter.'],
  ['Rôtisserie & grill', 'Porc braisé, côtes grillées et brochettes, cuits devant toi.'],
  ['Lounge & bar-grill', 'Pour la soirée : de la musique, des boissons et du grill.'],
  ['Boucherie-charcuterie', 'Le porc cru ou préparé, pour cuisiner chez toi.'],
  ['Traiteur & événements', 'Pour les fêtes, les mariages et les repas de famille.'],
];

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const linkify = (s) => esc(s).replace(LEGAL.email, `<a href="mailto:${LEGAL.email}">${LEGAL.email}</a>`);
const mail = (subject) => `mailto:${LEGAL.email}?subject=${encodeURIComponent(subject)}`;

const NAV = [
  ['/', 'Accueil'],
  ['/application', 'L’application'],
  ['/vendeurs', 'Pour les spots'],
  ['/localisation', 'Localisation'],
  ['/faq', 'FAQ'],
  ['/contact', 'Contact'],
];
const LEGAL_NAV = [
  ['/conditions', 'Conditions d’utilisation'],
  ['/confidentialite', 'Politique de confidentialité'],
  ['/suppression-compte', 'Supprimer son compte'],
];

const CSS = `
@font-face { font-family: "Fredoka"; font-weight: 700; src: url("/fredoka.ttf"); font-display: swap; }
:root { --creme:#FBF7EF; --sable:#E6DBC9; --peche:#FFE0CE; --brun:#3A1A14; --taupe:#7A6A5C; --orange:#F96A1B; --fonce:#B2450B; --blanc:#fff; }
* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body { margin:0; min-height:100dvh; display:flex; flex-direction:column; background:var(--creme); color:var(--brun); font:18px/1.6 ui-rounded,"SF Pro Rounded",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif; overflow-x:hidden; }
a { color:var(--fonce); }
:focus-visible { outline:3px solid var(--brun); outline-offset:3px; border-radius:6px; }
.wrap { width:100%; max-width:1180px; margin:0 auto; padding:0 clamp(20px,5vw,56px); }
.display, h1, h2 { font-family:"Fredoka",ui-rounded,sans-serif; font-weight:700; letter-spacing:-.02em; }

/* En-tête */
.top { position:sticky; top:0; z-index:10; background:rgba(251,247,239,.92); backdrop-filter:blur(10px); border-bottom:1px solid var(--sable); }
.top .wrap { display:flex; align-items:center; gap:20px; min-height:68px; }
.marque { display:flex; align-items:center; gap:10px; color:var(--brun); text-decoration:none; font:700 24px/1 "Fredoka",ui-rounded,sans-serif; }
.marque img { width:40px; height:40px; border-radius:11px; box-shadow:0 4px 12px rgba(58,26,20,.2); }
.top nav { display:flex; gap:4px; margin-left:auto; flex-wrap:wrap; justify-content:flex-end; }
.top nav a { padding:8px 14px; border-radius:999px; color:var(--brun); text-decoration:none; font-weight:700; font-size:15px; }
.top nav a:hover { background:var(--peche); }
.top nav a[aria-current] { background:var(--brun); color:var(--creme); }

/* Boutons */
.btn { display:inline-flex; flex-direction:column; justify-content:center; min-height:54px; padding:6px 24px; border-radius:999px; background:var(--brun); color:var(--creme); text-decoration:none; font:700 17px/1.15 ui-rounded,system-ui,sans-serif; }
.btn small { font:600 11px/1.2 ui-rounded,system-ui,sans-serif; opacity:.75; }
.btn.orange { background:var(--orange); color:var(--brun); }
.btn.bientot { background:transparent; color:var(--brun); border:2px dashed var(--taupe); min-height:50px; }
.btn.clair { background:var(--blanc); color:var(--brun); box-shadow:0 8px 22px rgba(58,26,20,.12); }
.barre { display:inline-flex; flex-wrap:wrap; align-items:center; gap:8px; max-width:100%; padding:8px; background:var(--blanc); border-radius:999px; box-shadow:0 14px 34px rgba(58,26,20,.14); }
.barre .gratuit { padding:10px 18px; font-weight:800; }

/* Accueil */
.hero { position:relative; }
.hero::before { content:""; position:absolute; z-index:-1; width:62vmax; height:62vmax; right:-20vmax; top:-26vmax; border-radius:50%; background:var(--peche); }
.hero .wrap { display:grid; grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr); gap:clamp(24px,5vw,72px); align-items:center; padding-top:48px; padding-bottom:64px; }
.hero .wrap > * { min-width:0; }
h1 { font-size:clamp(46px,7.6vw,100px); line-height:.96; margin:0 0 22px; }
h1 em { font-style:normal; color:var(--fonce); }
.accroche { margin:0 0 30px; font-size:clamp(18px,2vw,22px); color:var(--taupe); max-width:32ch; }
.accroche strong { color:var(--brun); }
.note { margin:16px 0 0; font-size:15px; color:var(--taupe); }

/* Téléphone figé */
.tel { position:relative; width:min(100%,320px); margin:0 auto; aspect-ratio:645/1400; padding:10px; border-radius:17%/7.8%; background:#0c0c0c; box-shadow:inset 0 0 0 3px #4a4540,0 36px 64px rgba(58,26,20,.28); }
.tel .ecran { width:100%; height:100%; border-radius:14.5%/6.7%; overflow:hidden; background:var(--creme); }
.tel img { display:block; width:100%; height:100%; object-fit:cover; }
.tel.petit { width:min(100%,250px); }

/* Sections */
.bloc { padding:clamp(48px,8vw,96px) 0; }
.bloc.fond { background:var(--blanc); }
.bloc.peche { background:var(--peche); }
h2 { font-size:clamp(32px,4.6vw,52px); line-height:1.05; margin:0 0 14px; }
.chapo { margin:0 0 36px; color:var(--taupe); max-width:60ch; font-size:19px; }
.grille { display:grid; grid-template-columns:repeat(auto-fit,minmax(240px,1fr)); gap:16px; }
.carte { background:var(--blanc); border-radius:26px; padding:24px; box-shadow:0 10px 28px rgba(58,26,20,.08); }
.bloc.fond .carte { background:var(--creme); box-shadow:none; }
.carte h3 { margin:0 0 6px; font:700 22px/1.2 "Fredoka",ui-rounded,sans-serif; }
.carte p { margin:0; color:var(--taupe); font-size:17px; }
.num { display:inline-grid; place-items:center; width:38px; height:38px; margin-bottom:12px; border-radius:50%; background:var(--orange); color:var(--brun); font:700 20px/1 "Fredoka",ui-rounded,sans-serif; }
.liste { margin:0; padding:0; list-style:none; }
.liste li { position:relative; padding:8px 0 8px 32px; }
.liste li::before { content:""; position:absolute; left:4px; top:17px; width:12px; height:12px; border-radius:50%; background:var(--orange); }
.puces { display:flex; flex-wrap:wrap; gap:10px; margin:0; padding:0; list-style:none; }
.puces li { padding:10px 18px; border-radius:999px; background:var(--blanc); border:2px solid var(--sable); font-weight:700; }
.bloc.peche .puces li { border-color:transparent; }
.duo { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); gap:clamp(24px,5vw,72px); align-items:center; }
.duo.inverse > :first-child { order:2; }
.trio { display:grid; grid-template-columns:repeat(auto-fit,minmax(200px,1fr)); gap:clamp(20px,4vw,48px); justify-items:center; text-align:center; }
.trio h3 { margin:18px 0 4px; font:700 22px/1.2 "Fredoka",ui-rounded,sans-serif; }
.trio p { margin:0; color:var(--taupe); font-size:16px; max-width:26ch; }

/* Bandeau de fin */
.bandeau { background:var(--orange); }
.bandeau .wrap { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:24px; padding-top:44px; padding-bottom:44px; }
.bandeau h2 { margin:0; max-width:16ch; }
.bandeau .btns { display:flex; flex-wrap:wrap; gap:12px; }

/* Pages intérieures */
.entete { background:var(--peche); }
.entete .wrap { padding-top:56px; padding-bottom:44px; }
.entete h1 { font-size:clamp(38px,6vw,68px); margin-bottom:12px; }
.entete p { margin:0; color:var(--taupe); max-width:60ch; font-size:19px; }
.texte { max-width:780px; }
.texte section { background:var(--blanc); border-radius:24px; padding:20px 24px; margin:0 0 12px; }
.texte h2 { font-size:24px; margin:0 0 6px; letter-spacing:0; }
.texte p { margin:0; color:var(--taupe); }
details { background:var(--blanc); border-radius:20px; padding:4px 22px; margin:0 0 10px; }
summary { cursor:pointer; padding:14px 0; font-weight:800; list-style:none; display:flex; justify-content:space-between; gap:16px; }
summary::after { content:"+"; font:700 26px/1 "Fredoka",ui-rounded,sans-serif; color:var(--orange); }
details[open] summary::after { content:"–"; }
details p { margin:0 0 16px; color:var(--taupe); }
.contacts { display:grid; grid-template-columns:repeat(auto-fit,minmax(260px,1fr)); gap:16px; }
.contacts a.carte { display:block; text-decoration:none; color:var(--brun); }
.contacts a.carte:hover { box-shadow:0 14px 34px rgba(58,26,20,.16); }
.contacts .carte span { display:block; margin-top:10px; color:var(--fonce); font-weight:800; }

/* Pied de page */
.pied { margin-top:auto; background:var(--brun); color:var(--creme); }
.pied .wrap { display:grid; grid-template-columns:1.4fr 1fr 1fr; gap:32px; padding-top:44px; padding-bottom:36px; }
.pied a { color:var(--creme); text-decoration:none; }
.pied a:hover { text-decoration:underline; }
.pied h2 { font-size:16px; letter-spacing:0; margin:0 0 10px; color:var(--peche); }
.pied ul { margin:0; padding:0; list-style:none; line-height:2; font-size:16px; }
.pied p { margin:0; font-size:15px; opacity:.85; }
.pied .bas { grid-column:1 / -1; padding-top:20px; border-top:1px solid rgba(251,247,239,.2); font-size:14px; opacity:.75; }

@media (max-width:860px) {
  .top .wrap { flex-wrap:wrap; padding-top:10px; padding-bottom:10px; }
  .top nav { margin-left:0; justify-content:flex-start; width:100%; }
  .hero .wrap, .duo { grid-template-columns:1fr; }
  .hero .wrap { text-align:center; padding-top:32px; }
  .accroche { margin-left:auto; margin-right:auto; }
  .barre { justify-content:center; border-radius:28px; }
  .duo.inverse > :first-child { order:0; }
  .pied .wrap { grid-template-columns:1fr; }
  .bandeau .wrap { justify-content:center; text-align:center; }
}
`;

const storeButtons = (cls = '') => {
  const ios = STORES.ios
    ? `<a class="btn ${cls}" href="${STORES.ios}"><small>Disponible sur</small>App Store</a>`
    : `<span class="btn bientot" aria-disabled="true"><small>Bientôt sur</small>App Store</span>`;
  const android = STORES.android
    ? `<a class="btn ${cls}" href="${STORES.android}"><small>Disponible sur</small>Google Play</a>`
    : `<span class="btn bientot" aria-disabled="true"><small>Bientôt sur</small>Google Play</span>`;
  return ios + android;
};

const phone = (src, alt, cls = '') => `<div class="tel ${cls}"><div class="ecran"><img src="/${src}" alt="${esc(alt)}" width="645" height="1400"></div></div>`;

const page = ({ path, title, description, body }) => `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:image" content="${SITE}/logo.png">
<link rel="canonical" href="${SITE}${path === '/' ? '/' : path}">
<link rel="icon" href="/logo.png">
<link rel="stylesheet" href="/style.css">
</head>
<body>
<header class="top"><div class="wrap">
  <a class="marque" href="/"><img src="/logo.png" alt="">PorcHub</a>
  <nav aria-label="Pages">${NAV.map(([href, label]) => `<a href="${href}"${href === path ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>
</div></header>
${body}
<footer class="pied"><div class="wrap">
  <div>
    <a class="marque" href="/"><img src="/logo.png" alt="">PorcHub</a>
    <p style="margin-top:12px">Le bon spot à porc, près de toi.<br>Application gratuite pour Abidjan.</p>
  </div>
  <div><h2>Le site</h2><ul>${[...NAV, ['/telecharger', 'Télécharger']].map(([h, l]) => `<li><a href="${h}">${l}</a></li>`).join('')}</ul></div>
  <div><h2>Légal</h2><ul>${LEGAL_NAV.map(([h, l]) => `<li><a href="${h}">${l}</a></li>`).join('')}<li><a href="mailto:${LEGAL.email}">${LEGAL.email}</a></li></ul></div>
  <p class="bas">PorcHub · édité par ${esc(LEGAL.editors)} · ${esc(LEGAL.place)} · mise à jour : ${esc(LEGAL.updated)}</p>
</div></footer>
</body>
</html>
`;

const entete = (titre, texte) => `<div class="entete"><div class="wrap"><h1>${titre}</h1><p>${texte}</p></div></div>`;
const bandeau = `<div class="bandeau"><div class="wrap"><h2>Ce soir, on mange où ?</h2><div class="btns">${storeButtons('clair')}</div></div></div>`;
const legalBody = (titre, intro, sections) => `${entete(esc(titre), esc(intro))}
<div class="bloc"><div class="wrap texte">
${sections.map((s) => `<section><h2>${esc(s.heading)}</h2><p>${linkify(s.body)}</p></section>`).join('\n')}
</div></div>`;

const DELETION = [
  { heading: 'Depuis l’application', body: 'Ouvre PorcHub, va dans Profil, puis touche « Supprimer mon compte » et confirme. La suppression est immédiate.' },
  { heading: 'Sans l’application', body: `Écris à ${LEGAL.email} avec le numéro de téléphone de ton compte, en objet « Suppression de compte ». Nous vérifions que la demande vient bien de toi, puis ton compte est supprimé sous 7 jours.` },
  { heading: 'Ce qui est effacé', body: 'Ton compte (numéro, mot de passe, prénom), tes avis, tes listes de favoris, tes blocages et, si tu es vendeur, ton établissement et ses vidéos.' },
  { heading: 'Ce qui est gardé', body: 'Les signalements que tu as envoyés sont gardés pour la modération, sans aucun lien avec toi. Les compteurs anonymes des établissements (vues, appels) ne contiennent aucune donnée sur toi.' },
];

const FAQ = [
  ['PorcHub est-il gratuit ?', 'Oui. L’application est gratuite et sans publicité. Rien n’est payant dans cette première version.'],
  ['Où trouver l’application ?', 'Sur l’App Store pour iPhone. La version Android arrive bientôt sur Google Play : garde la page « Télécharger » en favori.'],
  ['Faut-il un compte ?', 'Oui. Ton prénom et ton numéro WhatsApp suffisent, sans mot de passe, et tu restes connecté sur ton téléphone.'],
  ['Comment fonctionne la connexion sans mot de passe ?', 'Ton téléphone garde une clé secrète qui le relie à ton compte. Si tu changes de téléphone, l’équipe peut te donner un code de récupération : écris-nous.'],
  ['PorcHub utilise-t-il ma position ?', 'Seulement si tu l’autorises, pour afficher les spots proches et les distances. Ta position reste sur ton téléphone : elle n’est jamais envoyée ni enregistrée sur nos serveurs.'],
  ['Comment ajouter mon spot ?', 'Depuis l’application, inscris ton spot gratuitement. Il est vérifié par l’équipe avant d’apparaître sur la carte. Plus de détails sur la page « Pour les spots ».'],
  ['Comment signaler un avis ou un spot ?', 'Utilise le signalement dans l’application, ou écris-nous par e-mail en décrivant l’avis ou la fiche.'],
  ['Comment supprimer mon compte ?', 'Depuis l’application (Profil, puis « Supprimer mon compte »), ou par e-mail. Les détails sont sur la page « Supprimer son compte ».'],
  ['Quelles villes sont couvertes ?', 'Abidjan et ses communes. La liste est sur la page « Localisation ».'],
];

const pages = [];
const add = (p) => pages.push(p);

add({
  path: '/', file: 'index.html',
  title: 'PorcHub – Le bon spot à porc, près de toi à Abidjan',
  description: 'PorcHub trouve le porc à Abidjan : restaurants, rôtisseries, lounges, boucheries et traiteurs, sur une seule carte. Gratuit.',
  body: `<section class="hero"><div class="wrap">
  <div>
    <h1>Le bon spot à <em>porc</em>, près de toi.</h1>
    <p class="accroche"><strong>Restaurants, grills, lounges, boucheries.</strong> Tout le porc d’Abidjan sur une seule carte.</p>
    <div class="barre"><span class="gratuit">Gratuit</span>${storeButtons()}</div>
    <p class="note">Déjà sur iPhone. Android : bientôt.</p>
  </div>
  ${phone('ecran-carte.png', 'La carte des spots à porc d’Abidjan')}
</div></section>

<section class="bloc fond"><div class="wrap">
  <h2>Trois gestes, et tu sais où aller.</h2>
  <p class="chapo">PorcHub répond avant que tu te déplaces : qui est ouvert, c’est combien, et c’est bon&nbsp;?</p>
  <div class="grille">
    <div class="carte"><span class="num">1</span><h3>Regarde la carte</h3><p>Tous les spots d’Abidjan, avec une mascotte selon le type de lieu.</p></div>
    <div class="carte"><span class="num">2</span><h3>Filtre en deux secondes</h3><p>Ouvert maintenant, bien noté, dans ton budget, dans ta commune.</p></div>
    <div class="carte"><span class="num">3</span><h3>Pars en un toucher</h3><p>Appelle, écris sur WhatsApp ou lance l’itinéraire.</p></div>
  </div>
</div></section>

<section class="bloc"><div class="wrap">
  <h2>Cinq sortes de spots.</h2>
  <p class="chapo">Du grill du coin à la boucherie, PorcHub les range pour toi.</p>
  <div class="grille">${TYPES.map(([t, d]) => `<div class="carte"><h3>${t}</h3><p>${d}</p></div>`).join('')}</div>
</div></section>

<section class="bloc peche"><div class="wrap duo">
  <div>
    <h2>Tu tiens un spot ?</h2>
    <p class="chapo">Inscris-le gratuitement. Ouvre ou ferme en un geste, mets à jour tes horaires, ton menu et tes prix, et réponds aux avis.</p>
    <a class="btn" href="/vendeurs">Voir la page des spots</a>
  </div>
  <div style="display:flex;justify-content:center">${phone('ecran-liste.png', 'La liste des spots, du plus proche au plus loin', 'petit')}</div>
</div></section>
${bandeau}`,
});

add({
  path: '/application', file: 'application.html',
  title: 'L’application PorcHub – carte, filtres et liste',
  description: 'Découvre PorcHub : la carte des spots à porc d’Abidjan, les filtres, la liste triée, les horaires, les menus, les vidéos et les avis.',
  body: `${entete('L’application', 'Tout ce qu’il faut pour choisir le bon spot, sans quitter ton téléphone.')}
<section class="bloc"><div class="wrap">
  <div class="trio">
    <div>${phone('ecran-carte.png', 'La carte des spots', 'petit')}<h3>Tout sur une carte</h3><p>Chaque spot a sa mascotte selon son type. Touche-en un pour voir sa fiche.</p></div>
    <div>${phone('ecran-filtres.png', 'Les filtres', 'petit')}<h3>Tes filtres en deux secondes</h3><p>Distance, note, ouvert maintenant, budget, type de spot.</p></div>
    <div>${phone('ecran-liste.png', 'La liste des spots', 'petit')}<h3>Le plus proche d’abord</h3><p>Trie par distance, par note ou avec les ouverts en premier.</p></div>
  </div>
</div></section>
<section class="bloc fond"><div class="wrap duo">
  <div>
    <h2>Tout savoir avant d’y aller.</h2>
    <ul class="liste">
      <li>Les horaires du jour et de la semaine, et si c’est ouvert en ce moment.</li>
      <li>Le menu, avec les prix.</li>
      <li>Les vidéos du spot, filmées par le vendeur.</li>
      <li>Les avis des clients, avec la note et les réponses du spot.</li>
      <li>Un toucher pour appeler, écrire sur WhatsApp ou lancer l’itinéraire.</li>
    </ul>
  </div>
  <div>
    <h2>Garde tes adresses.</h2>
    <ul class="liste">
      <li>Range tes spots dans des listes : « À tester », « Mes préférés »…</li>
      <li>Donne ton avis : une note globale et une note par critère.</li>
      <li>Recherche par spot, par plat ou par commune.</li>
      <li>Reçois des alertes si tu les actives : nouveau spot, nouvelle vidéo ou offre d’un spot favori.</li>
    </ul>
  </div>
</div></section>
${bandeau}`,
});

add({
  path: '/vendeurs', file: 'vendeurs.html',
  title: 'Pour les spots – inscris ton établissement sur PorcHub',
  description: 'Restaurant, rôtisserie, lounge, boucherie ou traiteur : inscris ton spot gratuitement sur PorcHub et fais-toi trouver à Abidjan.',
  body: `${entete('Tu tiens un spot ?', 'Inscris ton établissement gratuitement et fais-toi trouver par ceux qui ont envie de porc, près de chez toi.')}
<section class="bloc"><div class="wrap">
  <div class="grille">
    <div class="carte"><span class="num">1</span><h3>Inscris-toi</h3><p>Depuis l’application, crée ton spot. C’est gratuit.</p></div>
    <div class="carte"><span class="num">2</span><h3>Nous vérifions</h3><p>L’équipe valide ton spot avant qu’il apparaisse sur la carte.</p></div>
    <div class="carte"><span class="num">3</span><h3>Tu es trouvé</h3><p>Les clients te voient sur la carte, dans la liste et dans la recherche.</p></div>
  </div>
</div></section>
<section class="bloc fond"><div class="wrap duo">
  <div>
    <h2>Ce que tu gères toi-même.</h2>
    <ul class="liste">
      <li>Ouvre ou ferme ton spot en un geste.</li>
      <li>Mets à jour tes horaires, ton menu et tes prix.</li>
      <li>Publie des vidéos de tes plats.</li>
      <li>Réponds aux avis de tes clients.</li>
      <li>Suis combien de clients voient ta fiche, t’appellent ou demandent l’itinéraire (comptés sans savoir qui).</li>
    </ul>
  </div>
  <div>
    <h2>Les spots acceptés.</h2>
    <ul class="puces">${TYPES.map(([t]) => `<li>${t}</li>`).join('')}</ul>
    <p class="note">Une question avant de t’inscrire ? <a href="${mail('Question d’un vendeur')}">Écris-nous</a>.</p>
  </div>
</div></section>
${bandeau}`,
});

add({
  path: '/localisation', file: 'localisation.html',
  title: 'Localisation – PorcHub à Abidjan et dans ses communes',
  description: 'PorcHub couvre Abidjan et ses communes : Cocody, Yopougon, Marcory, Plateau, Treichville, Abobo et plus. Comment ta position est utilisée.',
  body: `${entete('Localisation', 'PorcHub est fait pour Abidjan et ses communes.')}
<section class="bloc"><div class="wrap">
  <h2>Les communes.</h2>
  <p class="chapo">Choisis ta commune dans l’application : elle sert de point de départ pour les distances et pour les alertes.</p>
  <ul class="puces">${COMMUNES.map((c) => `<li>${c}</li>`).join('')}</ul>
  <p class="note">Ton quartier n’est pas dans la liste, ou ton spot est ailleurs ? <a href="${mail('Une commune à ajouter')}">Dis-le-nous</a>.</p>
</div></section>
<section class="bloc fond"><div class="wrap duo">
  <div>
    <h2>Ta position reste chez toi.</h2>
    <p class="chapo" style="margin-bottom:0">Si tu l’autorises, ta position sert à afficher les spots proches et les distances. Elle reste sur ton téléphone : elle n’est jamais envoyée ni enregistrée sur nos serveurs. Tu peux retirer l’autorisation à tout moment dans les réglages du téléphone.</p>
    <p class="note"><a href="/confidentialite">Lire la politique de confidentialité</a></p>
  </div>
  ${phone('ecran-carte.png', 'La carte avec les spots proches', 'petit')}
</div></section>
${bandeau}`,
});

add({
  path: '/faq', file: 'faq.html',
  title: 'FAQ – questions fréquentes sur PorcHub',
  description: 'Gratuit, compte, position, ajouter un spot, supprimer son compte : les réponses aux questions fréquentes sur PorcHub.',
  body: `${entete('Questions fréquentes', 'Tu ne trouves pas ta réponse ? Écris-nous, nous répondons volontiers.')}
<section class="bloc"><div class="wrap texte">
${FAQ.map(([q, r]) => `<details><summary>${esc(q)}</summary><p>${linkify(r)}</p></details>`).join('\n')}
<p style="margin-top:24px"><a class="btn orange" href="/contact">Nous contacter</a></p>
</div></section>`,
});

add({
  path: '/contact', file: 'contact.html',
  title: 'Contact – écrire à l’équipe PorcHub',
  description: 'Une question, un problème, un spot à ajouter ? Écris à l’équipe PorcHub par e-mail.',
  body: `${entete('Contact', 'Une question, un problème, une idée ? L’équipe te répond par e-mail.')}
<section class="bloc"><div class="wrap">
  <div class="contacts">
    <a class="carte" href="${mail('Question sur PorcHub')}"><h3>Une question</h3><p>Sur l’application, ton compte ou le site.</p><span>Écrire →</span></a>
    <a class="carte" href="${mail('Je veux inscrire mon spot')}"><h3>Inscrire mon spot</h3><p>Tu tiens un restaurant, un grill, un lounge, une boucherie ou un traiteur.</p><span>Écrire →</span></a>
    <a class="carte" href="${mail('Signaler un problème')}"><h3>Signaler un problème</h3><p>Un avis, une fiche ou un bug à nous montrer.</p><span>Écrire →</span></a>
    <a class="carte" href="${mail('Suppression de compte')}"><h3>Supprimer mon compte</h3><p>Écris avec le numéro de ton compte. Suppression sous 7 jours.</p><span>Écrire →</span></a>
  </div>
  <div class="texte" style="margin-top:40px">
    <section><h2>L’équipe</h2><p>PorcHub est édité par ${esc(LEGAL.editors)}, ${esc(LEGAL.place)}.</p></section>
    <section><h2>Adresse e-mail</h2><p><a href="mailto:${LEGAL.email}">${LEGAL.email}</a></p></section>
  </div>
</div></section>`,
});

add({
  path: '/telecharger', file: 'telecharger.html',
  title: 'Télécharger PorcHub – App Store et Google Play',
  description: 'PorcHub est disponible sur l’App Store. La version Android arrive bientôt sur Google Play. Gratuit.',
  body: `${entete('Télécharger PorcHub', 'Gratuit, sans publicité.')}
<section class="bloc"><div class="wrap duo">
  <div>
    <div class="barre" style="margin-bottom:20px">${storeButtons()}</div>
    <ul class="liste">
      <li><strong>iPhone :</strong> disponible sur l’App Store.</li>
      <li><strong>Android :</strong> bientôt sur Google Play. Garde ce lien : c’est ici que l’annonce apparaîtra.</li>
    </ul>
  </div>
  ${phone('ecran-carte.png', 'La carte des spots à porc d’Abidjan', 'petit')}
</div></section>`,
});

add({ path: '/conditions', file: 'conditions.html', title: 'Conditions d’utilisation – PorcHub', description: 'Les règles d’utilisation de l’application PorcHub.', body: legalBody('Conditions d’utilisation', 'Les règles d’utilisation de l’application PorcHub.', CONDITIONS) });
add({ path: '/confidentialite', file: 'confidentialite.html', title: 'Politique de confidentialité – PorcHub', description: 'Comment PorcHub traite tes données personnelles.', body: legalBody('Politique de confidentialité', 'Comment PorcHub traite tes données personnelles.', CONFIDENTIALITE) });
add({ path: '/suppression-compte', file: 'suppression-compte.html', title: 'Supprimer son compte – PorcHub', description: 'Tu peux supprimer ton compte et tes données à tout moment.', body: legalBody('Supprimer son compte PorcHub', 'Tu peux supprimer ton compte et tes données à tout moment.', DELETION) });
add({
  path: '', file: '404.html', title: 'Page introuvable – PorcHub', description: 'Cette page n’existe pas.',
  body: `${entete('Page introuvable', 'Cette page n’existe pas ou a changé d’adresse.')}<section class="bloc"><div class="wrap"><a class="btn orange" href="/">Retour à l’accueil</a></div></section>`,
});

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);
for (const f of ['logo.png', 'fredoka.ttf', 'ecran-carte.png', 'ecran-filtres.png', 'ecran-liste.png']) copyFileSync(`landing/${f}`, `${OUT}/${f}`);
writeFileSync(`${OUT}/style.css`, CSS);
for (const p of pages) writeFileSync(`${OUT}/${p.file}`, page(p));
const indexables = pages.filter((p) => p.path);
writeFileSync(`${OUT}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${indexables.map((p) => `  <url><loc>${SITE}${p.path}</loc></url>`).join('\n')}\n</urlset>\n`);
writeFileSync(`${OUT}/robots.txt`, `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
writeFileSync(`${OUT}/_headers`, ['/*', '  X-Frame-Options: DENY', "  Content-Security-Policy: default-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; frame-ancestors 'none'", '  Referrer-Policy: strict-origin-when-cross-origin', '  X-Content-Type-Options: nosniff', '/*.png', '  Cache-Control: public, max-age=86400', ''].join('\n'));
console.log(`${pages.length} pages construites dans ${OUT}/`);

if (!process.argv.includes('--build')) {
  const r = spawnSync('npx', ['wrangler', 'deploy', '--config', 'wrangler.landing.jsonc'], { stdio: 'inherit' });
  process.exit(r.status ?? 1);
}
