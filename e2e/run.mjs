/** Robot : clique dans la version web, relève les erreurs, vérifie la mise en page et prend des captures. */
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { FAKE_PORT, fakeSupabase } from './fake-supabase.mjs';
import { serve } from './serve.mjs';

// ROBOT=store : captures des fiches stores, au format exact de l'iPhone (393 x 764 points, x3), avec des données
// présentables (adresses et nom de spot), dans e2e/captures-store/. Puis `node e2e/store-visuels.mjs`.
// ROBOT=flyer : captures pour les flyers et affiches, exactement à la taille d'un iPhone (393 x 852 points, x3) avec
// la marge de la barre d'état et du bandeau du bas (54 et 34 points), dans e2e/captures-flyer/. Mêmes données
// présentables que le mode store ; la maquette d'iPhone (flyer/gen.py, iphone()) ajoute l'heure et l'îlot.
const FLYER = process.env.ROBOT === 'flyer';
const STORE = process.env.ROBOT === 'store' || FLYER;
const SIZES = FLYER ? { standard: { width: 393, height: 852 } } : STORE ? { standard: { width: 393, height: 764 } } : { standard: { width: 390, height: 844 }, petit: { width: 320, height: 568 } };
const DIR = FLYER ? 'e2e/captures-flyer' : STORE ? 'e2e/captures-store' : 'e2e/captures';
const SCALE = STORE ? { deviceScaleFactor: 3 } : {};
const VENDOR = STORE ? 'Chez Mama Adjoua' : 'Lounge du Robot';
const RUES = ['Rue des Jardins', 'Boulevard de la Paix', 'Rue du Marché', 'Avenue des Cocotiers', 'Rue de la Pharmacie', 'Carrefour de la Gare'];
/** En mode store seulement : les adresses provisoires du faux serveur deviennent des rues présentables. */
const presentable = async (context) => {
  // Sans iPhone, la version web n'a pas de zone sûre : on la simule (Chrome sait le faire).
  if (FLYER) {
    // Posé avant la première navigation : l'application lit la zone sûre au chargement.
    const nouvelle = context.newPage.bind(context);
    // L'application web ne lit pas la zone sûre : on décale toute l'application de 54 points vers le bas (la barre d'état
    // de la maquette d'iPhone occupe cette bande), ce qui donne la même mise en page que sur un vrai iPhone.
    context.newPage = async () => {
      const p = await nouvelle();
      await p.addInitScript(() => {
        const pose = () => {
          const css = document.createElement('style');
          css.textContent = 'html,body{background:#FBF7EF !important} #root{position:absolute !important;left:0;right:0;top:54px;bottom:0;height:auto !important}';
          (document.head || document.documentElement).appendChild(css);
        };
        if (document.head || document.documentElement) pose(); else document.addEventListener('DOMContentLoaded', pose);
      });
      return p;
    };
  }
  return presentableRoutes(context);
};
const presentableRoutes = async (context) => STORE && context.route(/\/rest\/v1\/spots/, async (r) => {
  const res = await r.fetch();
  let i = 0;
  return r.fulfill({ response: res, body: (await res.text()).replace(/\[ADRESSE\], /g, () => `${RUES[i++ % RUES.length]}, `) });
});
const server = await serve('dist', { spa: true });
const supabase = await fakeSupabase();
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const problems = [];
// Refus voulus par les scénarios (code faux, numéro déjà pris, mot de passe du téléphone inconnu) : pas des erreurs.
const refusal = (url) => url.includes(`:${FAKE_PORT}/auth/v1/`) || url.includes(`:${FAKE_PORT}/functions/v1/compte`);
const noisy = (m) => ['error', 'warning'].includes(m.type()) && !(m.text().startsWith('Failed to load resource') && refusal(m.location().url));
await mkdir(DIR, { recursive: true });

// ROBOT=admin : seulement l'administration (pour aller vite pendant le travail).
for (const [label, viewport] of process.env.ROBOT === 'admin' ? [] : Object.entries(SIZES)) {
  const context = await browser.newContext({ ...SCALE, viewport, permissions: ['geolocation'], geolocation: { latitude: 5.35, longitude: -3.99 } }); await presentable(context);
  const page = await context.newPage();
  // Filet de sécurité : le robot ne doit jamais joindre un vrai projet Supabase.
  await context.route(/\.supabase\.co/, (r) => { problems.push(`[${label}] requête vers un vrai projet Supabase : ${r.request().url()}`); return r.abort(); });
  // 19 h à Abidjan, et l'horloge avance ensuite normalement (un temps figé bloquerait les animations).
  await page.clock.install({ time: new Date('2026-11-26T19:00:00Z') });
  page.on('pageerror', (e) => problems.push(`[${label}] erreur JS : ${e.message}`));
  // Les refus du faux serveur (mauvais mot de passe, numéro déjà pris) sont voulus par le scénario.
  // Le navigateur interrompt aussi la lecture d'une vidéo quand on change d'écran.
  const expected = (url) => refusal(url) || url.includes('/storage/v1/object/sign/videos/') || url.startsWith('blob:');
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !(m.text().startsWith('Failed to load resource') && expected(m.location().url)) && problems.push(`[${label}] console ${m.type()} : ${m.text()}`));
  page.on('requestfailed', (r) => !expected(r.url()) && problems.push(`[${label}] requête échouée : ${r.url()}`));

  const button = (name) => page.getByRole('button', { name, exact: true }).locator('visible=true');
  const at = async (path) => {
    await page.waitForURL((u) => u.pathname === path, { timeout: 8000 }).catch(() => problems.push(`[${label}] attendu ${path}, obtenu ${new URL(page.url()).pathname}`));
    await page.waitForTimeout(700);
  };
  const shot = async (name) => {
    await page.screenshot({ path: `${DIR}/${label}-${name}.png` });
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (wide > 0) problems.push(`[${label}] ${name} : débordement horizontal de ${wide}px`);
    // Chaque bouton visible doit rester atteignable (défilement permis) et mesurer au moins 44 px.
    // Si une fiche est ouverte, seuls ses boutons doivent répondre.
    const dialog = page.getByRole('dialog').locator('visible=true');
    const cover = page.getByTestId('recouvrement');
    const scope = (await dialog.count()) ? dialog.last() : (await cover.count()) ? cover : page;
    for (const b of await scope.getByRole('button').locator('visible=true').all()) {
      if ((await b.getAttribute('data-testid')) === 'marqueur') continue; // les marqueurs peuvent se chevaucher
      await b.scrollIntoViewIfNeeded();
      const box = await b.boundingBox();
      const id = await b.getAttribute('aria-label');
      if (box.height < 43.5 || box.width < 43.5) problems.push(`[${label}] ${name} : « ${id} » trop petit (${Math.round(box.width)}×${Math.round(box.height)})`);
      if (box.x < 0 || box.x + box.width > viewport.width + 1) problems.push(`[${label}] ${name} : « ${id} » sort de l'écran`);
      if (await b.isDisabled()) continue; // désactivé volontairement
      try { await b.click({ trial: true, timeout: 2000 }); } catch { problems.push(`[${label}] ${name} : « ${id} » non cliquable`); }
    }
    await page.evaluate(() => document.querySelectorAll('*').forEach((e) => (e.scrollTop = 0)));
  };

  await page.goto(server.url);
  await button('Commencer').waitFor();
  await page.waitForTimeout(900);
  await shot('01-splash');
  // Compte obligatoire (décision du 5 décembre 2026) : sans compte, même la carte renvoie à la connexion.
  await page.goto(`${server.url}/accueil`); await at('/connexion');
  await page.goto(server.url); await button('Commencer').waitFor(); await page.waitForTimeout(600);
  await button('Commencer').click(); await at('/connexion'); await shot('16-connexion');
  {
    const field = (name) => page.getByRole('textbox', { name, exact: true }).locator('visible=true');
    const sees = async (t) => (await page.getByText(t).locator('visible=true').count()) > 0;
    if (await sees(/Mode test/)) problems.push(`[${label}] mode test annoncé alors que le serveur est relié`);
    if ((await button('Plus tard').count()) || (await button('Retour').count())) problems.push(`[${label}] la connexion obligatoire se contourne`);
    await button('C’est parti').click();
    if (!(await sees('Écris ton prénom.'))) problems.push(`[${label}] prénom vide accepté`);
    await field('Ton prénom').fill('Aya');
    await field('Ton numéro WhatsApp').fill('0700000001');
    await field('Confirme ton numéro WhatsApp').fill('0700000010');
    await button('C’est parti').click();
    if (!(await sees('Les deux numéros ne sont pas pareils. Vérifie-les.'))) problems.push(`[${label}] numéros différents acceptés`);
    if (supabase.users.size) problems.push(`[${label}] un compte est créé avec des numéros différents`);
    await shot('16-connexion-erreur');
    await button('Lire les conditions').click(); await at('/conditions'); await button('Retour').click(); await at('/connexion');
    await field('Confirme ton numéro WhatsApp').fill('0700000001');
    await button('C’est parti').dblclick();
    await at('/onboarding/valeur');
    const aya = supabase.users.get('2250700000001');
    if (supabase.users.size !== 1 || aya?.name !== 'Aya' || !/^[A-Za-z0-9_-]{43}$/.test(aya?.password ?? '')) problems.push(`[${label}] compte client mal créé : ${JSON.stringify([...supabase.users.values()])}`);
  }
  await shot('02-valeur');
  await button('Suivant').click(); await at('/onboarding/localisation'); await shot('03-localisation');
  await button('Retour').click(); await at('/onboarding/valeur');
  await button('Suivant').click(); await at('/onboarding/localisation');
  await button('Activer ma position').dblclick(); await at('/onboarding/notifications'); await shot('03b-notifications');
  await button('Retour').click(); await at('/onboarding/localisation'); // un double toucher ne doit pas empiler deux écrans
  await button('Plus tard').click(); await at('/onboarding/notifications');
  await button('Pas maintenant').click(); await at('/onboarding/commune'); await shot('04-commune');
  for (const c of ['Yopougon', 'Adjamé', 'Port-Bouët', 'Marcory']) await button(c).click();
  const selected = await page.locator('[aria-selected="true"]').allInnerTexts();
  if (selected.join() !== 'Marcory') problems.push(`[${label}] sélection de commune incorrecte : ${selected}`);
  await button("C'est parti").click(); await at('/accueil');
  if (!(await button('Voir Nanan Lounge').count())) problems.push(`[${label}] la carte n'est pas centrée sur la commune choisie`);
  await shot('05-carte');
  await carte(page, { button, at, shot, label });
  await liste(page, { button, at, shot, label, viewport }).catch(async (e) => {
    await page.screenshot({ path: `${DIR}/echec.png` });
    console.log('ÉCHEC sur', page.url(), '\n', problems.join('\n'));
    throw e;
  });
  await fiche(page, { button, at, shot, label });
  await compte(page, context, { button, at, shot, label }).catch(async (e) => {
    await page.screenshot({ path: `${DIR}/echec.png` });
    console.log('ÉCHEC sur', page.url(), '\n', problems.join('\n'));
    throw e;
  });
  await etats(context, label);

  // Rechargement : le choix doit être conservé et l'introduction sautée.
  await page.goto(server.url);
  await page.waitForTimeout(900);
  await at('/accueil'); // déjà connecté : le lancement entre directement, sans « Commencer »

  // Accès direct à un écran du milieu : « Passer » doit fonctionner sans historique.
  await page.goto(`${server.url}/onboarding/valeur`);
  await button('Passer').click(); await at('/onboarding/notifications');
  await context.close();
  await partage(viewport, label);
  await vendeur(viewport, label);
}
await administration();

/** Administration (écrans 01 à 19, sans le 10) : ordinateur 1440×900, faux serveur uniquement. */
async function administration() {
  const label = 'admin';
  const viewport = { width: 1440, height: 900 };
  const check = (ok, message) => ok || problems.push(`[${label}] ${message}`);
  supabase.users.clear();
  Object.assign(supabase.db, { reviews: [], reports: [], vendorSpots: [], videos: [], notices: [], adminLog: [] });
  supabase.db.admins.clear(); supabase.db.suspended.clear(); supabase.db.broken.clear(); supabase.db.slow.clear();
  const at0 = '2026-11-26T10:00:00Z';
  const person = (n, name) => {
    const u = { id: `00000000-0000-0000-0000-0000000009${n}`, phone: `22507000000${n}`, name, pin: '2580', password: 'x', created_at: at0, last_sign_in_at: at0 };
    supabase.users.set(u.phone, u);
    return u;
  };
  const boss = person('90', 'Kamfal');
  const vendor = person('91', 'Koffi');
  const client = person('92', 'Awa');
  person('93', 'Moussa');
  supabase.db.admins.set(boss.id, { role: 'admin', alerts: { spots: true, videos: true, reports: true } });
  const model = (await import('../src/data/spots.ts')).SPOTS[0];
  supabase.db.vendorSpots.push({ id: 'v-admin', owner: vendor.id, name: 'Chez Koffi', type: 'four', commune: 'Yopougon', address: 'Rue 12, Sideci', landmark: 'Face à la pharmacie', latitude: 5.34, longitude: -4.07, hours: model.hours, price_min: 1500, price_max: 3000, dishes: [{ name: 'Porc au four', price: 2000 }], phone: '+2250700000091', published: false, refusal: '', submitted_at: at0 });
  supabase.db.videos.push({ id: 'vid-admin', owner: vendor.id, spot_id: 'v-admin', path: `${vendor.id}/four.mp4`, caption: 'Le four du soir', duration: 22, status: 'pending', refusal: '', created_at: at0 });
  supabase.db.reviews.push({ id: 'rev-admin', user_id: client.id, spot_id: 'tantie-awa', stars: 1, body: 'Une arnaque, trop cher pour ce que c’est', commune: 'Cocody', updated_at: at0 });
  supabase.db.reviews.push({ id: 'rev-admin2', user_id: client.id, spot_id: 'chez-nanan', stars: 2, body: 'Service lent', commune: 'Cocody', updated_at: at0 });
  supabase.db.reports.push({ id: 'rep-admin', review_id: 'rev-admin2', spot_id: 'chez-nanan', reason: 'Propos insultants', status: 'open', created_at: at0, reporter_id: vendor.id });

  const context = await browser.newContext({ ...SCALE, viewport, acceptDownloads: true }); await presentable(context);
  await context.route(/\.supabase\.co/, (r) => { problems.push(`[${label}] requête vers un vrai projet Supabase`); return r.abort(); });
  await context.addInitScript(() => {
    window.Notification = class { static get permission() { return 'granted'; } static async requestPermission() { return 'granted'; } constructor() {} };
  });
  const page = await context.newPage();
  // 19 h à Abidjan, et l'horloge avance ensuite normalement (un temps figé bloquerait les animations).
  await page.clock.install({ time: new Date('2026-11-26T19:00:00Z') });
  page.on('pageerror', (e) => problems.push(`[${label}] erreur JS ${e.message}`));
  // Panne voulue (Communes) et vidéo d'essai sans fichier.
  const broken = (url) => url.includes('/rpc/admin_communes') || url.includes('/storage/v1/object/sign/videos/') || refusal(url);
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !(m.text().startsWith('Failed to load resource') && broken(m.location().url)) && problems.push(`[${label}] console ${m.text()} ${m.location().url}`));
  const button = (name) => page.getByRole('button', { name, exact: true }).locator('visible=true');
  const link = (name) => page.getByRole('link', { name, exact: true }).locator('visible=true');
  const field = (name) => page.getByLabel(name, { exact: true }).locator('visible=true');
  const pause = (ms = 900) => page.waitForTimeout(ms);
  const sees = async (t) => (await page.getByText(t).locator('visible=true').count()) > 0;
  const go = async (path) => { await page.goto(`${server.url}${path}`); await pause(1500); };
  const shot = async (name) => {
    await pause(400);
    await page.screenshot({ path: `${DIR}/${label}-${name}.png` });
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (wide > 0) problems.push(`[${label}] ${name} : débordement horizontal de ${wide}px`);
    const modal = page.getByRole('alert').filter({ has: page.getByRole('button') }).locator('visible=true');
    const scope = (await modal.count()) ? modal.last() : page;
    for (const b of await scope.getByRole('button').locator('visible=true').all()) {
      const box = await b.boundingBox();
      if (!box) continue;
      if (box.height < 31.5 || box.width < 31.5) problems.push(`[${label}] ${name} : « ${await b.getAttribute('aria-label')} » trop petit (${Math.round(box.width)}×${Math.round(box.height)})`);
    }
  };
  const login = async (number, code = '2580') => {
    await field('Ton numéro').fill(number);
    await field('Ton code à 4 chiffres').fill(code);
    await button('Me connecter').click(); await pause(2000);
  };

  try {
    // 01 · Connexion ; un compte hors équipe est refusé.
    await go('/admin');
    await shot('a01-connexion');
    await login('0700000090', '1111');
    check(await sees(/Code incorrect/), 'un code admin faux est accepté');
    await login('0700000092');
    check(await sees('Accès réservé à l’équipe PorcHub.'), 'un compte hors équipe entre dans l’administration');
    await button('Se déconnecter').click(); await pause(1500);
    await login('0700000090');

    // 02 · Tableau de bord.
    check(await sees('Tableau de bord'), 'tableau de bord absent après connexion');
    await shot('a02-tableau');
    await page.getByRole('radio', { name: '30 jours' }).click(); await pause(1200);
    check(await sees('Source : inscriptions vendeurs · 30 j'), 'la période ne change pas');

    // 03, 13, 14, 18 · Restaurants.
    supabase.db.slow.add('admin_spots');
    await link('Restaurants').click(); await pause(500);
    await shot('a13-chargement');
    supabase.db.slow.clear();
    await pause(2000);
    await shot('a03-restaurants');
    check(await sees('Chez Koffi'), 'le restaurant en attente n’est pas listé');
    await field('Nom ou commune').fill('zzzz'); await pause();
    await shot('a14-aucun-resultat');
    await button('Effacer les filtres').click(); await pause();
    await page.getByRole('checkbox', { name: 'Sélectionner Chez Koffi' }).click();
    await page.getByRole('checkbox', { name: `Sélectionner ${model.name}` }).click(); await pause();
    await shot('a18-selection');
    await page.getByRole('checkbox', { name: 'Sélectionner Chez Koffi' }).click();
    await page.getByRole('checkbox', { name: `Sélectionner ${model.name}` }).click(); await pause();

    // 04, 19 · Fiche restaurant : validation.
    await button('Chez Koffi').click(); await pause(1500);
    await shot('a04-restaurant');
    await button('Valider').first().click(); await pause(1500);
    check(supabase.db.vendorSpots[0].published, 'la validation n’a pas publié le restaurant');
    await shot('a19-succes');

    // 05, 15 · Vidéos.
    await link('Contenus').click(); await pause(1500);
    await shot('a05-videos');
    await button('Approuver').click(); await pause(1500);
    check(supabase.db.videos[0].status === 'approved', 'la vidéo n’est pas approuvée');
    await shot('a15-rien-a-moderer');

    // 06 · Avis (mot sensible).
    await page.getByRole('tab', { name: 'Avis' }).click(); await pause(1500);
    check(await sees('Une arnaque, trop cher pour ce que c’est'), 'l’avis avec un mot sensible n’est pas à vérifier');
    await shot('a06-avis');

    // 07 · Signalements : « Avertir » envoie un message dans l'application.
    await page.getByRole('tab', { name: 'Signalements' }).click(); await pause(1500);
    await shot('a07-signalements');
    await button('Avertir l’auteur').click(); await pause();
    await field('Message').fill('Merci de rester courtois dans tes avis.');
    await button('Envoyer').click(); await pause(1500);
    check(supabase.db.notices.some((n) => n.user_id === client.id), 'l’avertissement n’est pas envoyé');

    // 08, 09, 17 · Utilisateurs.
    await link('Utilisateurs').click(); await pause(1500);
    await shot('a08-utilisateurs');
    await button('Awa').click(); await pause(1500);
    await shot('a09-utilisateur');
    await button('Supprimer').click(); await pause();
    await shot('a17-suppression');
    check(await button('Supprimer définitivement').isDisabled(), 'la suppression ne demande pas SUPPRIMER');
    await button('Annuler').click(); await pause();
    await button('Afficher le numéro').click(); await pause();
    await field('Raison de la consultation').fill('Litige signalé par un vendeur');
    await button('Afficher').click(); await pause(1200);
    check(await sees('+2250700000092'), 'le numéro n’est pas affiché après la raison');
    // Nouveau téléphone ou code oublié : l'équipe donne un code de récupération.
    await button('Donner un code de récupération').click(); await pause(1200);
    check((await sees('482 913')) && supabase.users.get('2250700000092')?.recup === '482913', 'le code de récupération n’est pas donné');
    await shot('a09-code-recuperation');

    // 11, 16 · Communes, puis panne du serveur.
    await link('Communes').click(); await pause(1500);
    await shot('a11-communes');
    supabase.db.broken.add('admin_communes');
    await page.reload(); await pause(2000);
    await shot('a16-erreur');
    supabase.db.broken.clear();
    await button('Réessayer').click(); await pause(1500);
    check(await sees('Densité minimale :'), 'la page Communes ne revient pas après « Réessayer »');

    // 12 · Paramètres : équipe, motifs.
    await link('Paramètres').click(); await pause(1500);
    await shot('a12-parametres');
    await button('Inviter un membre').click(); await pause();
    await field('Numéro de téléphone').fill('0700000093');
    await button('Ajouter à l’équipe').click(); await pause(1500);
    check([...supabase.db.admins.values()].some((a) => a.role === 'moderator'), 'l’invitation n’ajoute pas le membre');
    await button('Ajouter un motif').click(); await pause();
    await page.keyboard.type('Son trop faible'); await page.keyboard.press('Enter'); await pause(1200);
    check(supabase.db.settings.refusal_reasons.includes('Son trop faible'), 'le motif ajouté n’est pas enregistré');

    // Recherche globale.
    await field('Rechercher un restaurant, un utilisateur, un avis').fill('Koffi'); await pause(1500);
    check(await sees('Chez Koffi'), 'la recherche ne trouve pas le restaurant');
  } catch (e) {
    await page.screenshot({ path: `${DIR}/echec.png` });
    problems.push(`[${label}] arrêt sur ${new URL(page.url()).pathname} : ${e.message.split('\n')[0]}`);
  }
  await context.close();

  // L'auteur averti voit le message à l'ouverture de l'application, une seule fois.
  const phone = await browser.newContext({ ...SCALE, viewport: SIZES.standard }); await presentable(phone);
  const app = await phone.newPage();
  await app.clock.install({ time: new Date('2026-11-26T19:00:00Z') });
  app.on('pageerror', (e) => problems.push(`[${label}] application : erreur JS ${e.message}`));
  await app.goto(`${server.url}/vendeur/compte?mode=connexion`); await app.waitForTimeout(1500);
  await app.getByLabel('Ton numéro WhatsApp', { exact: true }).fill('0700000092');
  await app.getByLabel('Ton code à 4 chiffres', { exact: true }).fill('2580');
  await app.getByRole('button', { name: 'Me connecter', exact: true }).click(); await app.waitForTimeout(2500);
  check((await app.getByText('Merci de rester courtois dans tes avis.').count()) > 0, 'le message de l’équipe ne s’affiche pas dans l’application');
  await app.screenshot({ path: `${DIR}/${label}-message-equipe.png` });
  await app.getByRole('button', { name: 'J’ai compris', exact: true }).click().catch(() => {}); await app.waitForTimeout(1000);
  check(supabase.db.notices.every((n) => n.seen_at), 'le message n’est pas marqué comme lu');

  // Sur téléphone, l'administration renvoie vers un ordinateur.
  await app.goto(`${server.url}/admin`); await app.waitForTimeout(1500);
  check((await app.getByText('Ouvre l’administration sur un ordinateur.').count()) > 0, 'l’administration s’ouvre sur un téléphone');
  await app.screenshot({ path: `${DIR}/${label}-telephone.png` });
  await phone.close();
}

/** Écrans 05, 05b, 06 : touche chaque commande de la carte. */
async function carte(page, { button, at, shot, label }) {
  const check = (ok, message) => ok || problems.push(`[${label}] ${message}`);
  const visible = (t) => page.getByText(t).locator('visible=true').count();
  const markers = () => page.getByTestId('marqueur').count();
  const tab = (n) => page.getByRole('tab', { name: `Onglet ${n}` }).locator('visible=true');

  // Aucune commande de la carte ne doit en recouvrir une autre.
  const boxes = [];
  for (const n of ['Rechercher', 'Filtres', 'Légende', 'Liste', 'Zoom avant', 'Zoom arrière', 'Autour de moi', 'Voir Nanan Lounge']) boxes.push([n, await button(n).boundingBox()]);
  for (const [i, [a, x]] of boxes.entries())
    for (const [b, y] of boxes.slice(i + 1))
      check(!(x.x < y.x + y.width && y.x < x.x + x.width && x.y < y.y + y.height && y.y < x.y + x.height), `« ${a} » chevauche « ${b} »`);

  // Cocody pour la suite.
  await page.evaluate(() => localStorage.setItem('porchub.preferences.v1', '{"commune":"Cocody","communeChosen":true,"onboarded":true}'));
  await page.reload();
  await button('Voir Chez Tantie Awa').waitFor();
  await page.waitForTimeout(900);
  await shot('05-carte-cocody');

  const all = await markers();
  for (const f of ['Ouvert maintenant', 'Grill', 'Lounge', 'Livraison']) { await button(f).click(); await button(f).click(); }
  check((await markers()) === all, 'les filtres activés puis retirés ne rendent pas les mêmes marqueurs');
  await button('Grill').click();
  check((await markers()) < all, 'le filtre Grill ne réduit pas les marqueurs');
  await button('Grill').click();

  await button('Zoom arrière').click(); await button('Zoom arrière').click();
  const groups = page.getByRole('button', { name: /spots regroupés/ });
  check((await groups.count()) > 0, 'aucun groupe après deux zooms arrière');
  await shot('05-carte-groupes');
  if (await groups.count()) await groups.first().click();
  for (let i = 0; i < 12; i++) await button('Zoom avant').click();
  for (let i = 0; i < 12; i++) await button('Zoom arrière').click();
  await button('Autour de moi').click();
  await page.waitForTimeout(800);

  await button('Légende').click(); await page.waitForTimeout(600); await shot('05b-legende');
  await button('Fermer').click();
  check(!(await visible('Légende de la carte')), 'la légende ne se ferme pas');
  await button('Légende').click(); await page.waitForTimeout(700); await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  check(!(await visible('Légende de la carte')), 'la légende ne se ferme pas avec Échap / retour');

  await page.goto(page.url().replace(/\/[^/]*$/, '/accueil'));
  await button('Voir Chez Tantie Awa').click(); await page.waitForTimeout(600);
  await shot('06-fiche');
  await button('Appeler').click();
  check(await visible('Spot de test : aucun numéro pour le moment.'), 'pas de message après « Appeler »');
  await button('WhatsApp').click();
  await button('Son').click();
  const popup = page.context().waitForEvent('page', { timeout: 5000 }).catch(() => null);
  await page.context().route('https://www.google.com/**', (r) => r.fulfill({ body: 'ok' }));
  await page.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; });
  await button('Itinéraire').click();
  await page.waitForTimeout(500);
  const opened = await page.evaluate(() => window.__opened);
  check(opened?.[0]?.includes('destination=5.3658,-3.987'), `itinéraire incorrect : ${opened}`);
  void popup;
  await button('Fermer').click();
  check(!(await visible('Voir la fiche complète')), 'la fiche ne se ferme pas');

  await button('Voir Chez Tantie Awa').click();
  await button('Voir la fiche complète').click(); await at('/spot/tantie-awa');
  await button('Retour').click(); await at('/accueil');
  await button('Voir Chez Tantie Awa').click();
  await button('Ajouter aux favoris').click(); await page.waitForTimeout(500);
  await page.getByRole('checkbox', { name: 'À tester' }).click();
  await page.getByRole('checkbox', { name: 'À tester' }).click();
  await button('Terminé').click(); await page.waitForTimeout(400);
  check(await visible('Plats phares'), 'on ne revient pas à la fiche rapide après le choix des listes');
  await button('Fermer').click();
  for (const [name, path] of [['Favoris', '/favoris'], ['Profil', '/profil']]) {
    await tab(name).click(); await at(path);
    await tab('Carte').click(); await at('/accueil');
  }
}

/** Écrans 09 à 12 et 20. */
async function liste(page, { button, at, shot, label, viewport }) {
  const check = (ok, message) => ok || problems.push(`[${label}] ${message}`);
  const sees = async (t) => (await page.getByText(t).locator('visible=true').count()) > 0;
  const tab = (n) => page.getByRole('tab', { name: `Onglet ${n}` }).locator('visible=true');
  const field = page.getByRole('textbox', { name: 'Recherche' }).locator('visible=true');
  const cards = () => page.getByRole('button', { name: /^Voir (?!tous|\d)/ }).locator('visible=true').evaluateAll((l) => l.map((e) => e.getAttribute('aria-label')));
  const pause = () => page.waitForTimeout(700);

  await tab('Liste').click(); await at('/liste'); await shot('09-liste');
  check(await sees('13 spots · Cocody'), 'compte de la liste incorrect');
  const byDistance = await cards();
  await button('Note').click(); await pause();
  const byNote = await cards();
  check(byNote.join() !== byDistance.join(), 'le tri par note ne change rien');
  check(byNote.slice(0, 3).join() === 'Voir Chez Tantie Awa,Voir La Case du Four,Voir Boucherie Koffi', `ordre par note incorrect : ${byNote.slice(0, 3)}`);
  await button("Ouverts d'abord").click(); await button('Distance').click();
  // La liste doit défiler jusqu'au dernier spot.
  const last = page.getByRole('button', { name: /^Voir (?!tous|\d)/ }).locator('visible=true').last();
  await last.scrollIntoViewIfNeeded(); await last.click(); await pause();
  check(await sees('Voir la fiche complète'), 'la fiche ne s’ouvre pas depuis la liste');
  await button('Fermer').click();
  for (let i = 0; i < 3; i++) { await button('Carte').click(); await at('/accueil'); await tab('Liste').click(); await at('/liste'); }

  await button('Filtres').click(); await at('/filtres'); await shot('10-filtres');
  const slider = page.getByRole('slider').locator('visible=true');
  const track = await ((await slider.count()) ? slider : page.getByLabel('Distance maximale')).first().boundingBox();
  const drag = async (to) => {
    await page.mouse.move(track.x + track.width / 2, track.y + track.height / 2); await page.mouse.down();
    await page.mouse.move(to, track.y + track.height / 2, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(300);
  };
  await drag(track.x + 2); check(await sees('Moins de 500 m'), 'le curseur ne descend pas à 500 m');
  await drag(track.x + track.width - 2); check(await sees('Toutes distances'), 'le curseur ne revient pas à « sans limite »');
  await page.getByRole('switch', { name: 'Ferme tard' }).click();
  await page.getByRole('switch', { name: 'Ferme tard' }).click();
  await button('+ 8 autres').click();
  for (const c of ['Climatisé', 'Terrasse']) await button(c).click();
  check(await button('Aucun spot').isDisabled(), 'le bouton reste actif sans résultat');
  await button('Réinitialiser').click();
  await button('Lounge & bar-grill').click(); await button('Cocody').click(); await pause(); await shot('10-filtres-actifs');
  await button('Voir 1 spot').click(); await at('/liste'); await shot('09-liste-filtree');
  check(await sees('1 spot · Cocody'), 'le filtre n’est pas appliqué à la liste');
  await button('Filtres (actifs)').click(); await at('/filtres');
  await button('Réinitialiser').click(); await button('Voir 13 spots').click(); await at('/liste');

  await button('Carte').click(); await at('/accueil');
  await button('Rechercher').click(); await at('/recherche');
  await field.fill('braisé'); await field.press('Enter'); await at('/recherche/resultats'); await shot('12-resultats');
  for (const s of ['Spots', 'Plats', 'Communes', 'Tout']) await button(s).click();
  await field.fill('zzz'); await pause(); await shot('20-aucun-resultat');
  check(await sees('Rien trouvé pour « zzz »'), 'pas d’écran « aucun résultat »');
  await field.fill('marcory'); await pause();
  await page.getByRole('button', { name: /^Marcory, / }).locator('visible=true').click(); await at('/liste');
  check(await sees('1 spot · Marcory'), 'la commune n’ouvre pas la bonne liste');
  await button('Filtres (actifs)').click(); await button('Réinitialiser').click(); await button('Voir 13 spots').click(); await at('/liste');
  await button('Carte').click(); await at('/accueil');
  await button('Rechercher').click(); await at('/recherche'); await shot('11-recherche');
  await button('Rechercher à nouveau braisé').click(); await at('/recherche/resultats');
  await button('Effacer la recherche').click(); await at('/recherche');
  await button('Effacer l’historique').click();
  check(!(await sees('Récentes')), 'l’historique n’est pas effacé');
  await button('Retour').click(); await at('/accueil');

  // Accès direct, sans historique de navigation.
  const root = new URL(page.url()).origin;
  await page.goto(`${root}/filtres`); await button('Fermer').click(); await at('/liste');
  await page.goto(`${root}/recherche/resultats?q=braise`); await button('Retour').click(); await at('/accueil');
}

/** Écrans 07, 08 et signalement. */
async function fiche(page, { button, at, shot, label }) {
  const check = (ok, message) => ok || problems.push(`[${label}] ${message}`);
  const sees = async (t) => (await page.getByText(t).locator('visible=true').count()) > 0;
  const pause = () => page.waitForTimeout(700);

  // Chemin complet depuis la liste.
  await page.getByRole('tab', { name: 'Onglet Liste' }).locator('visible=true').click(); await at('/liste');
  await button('Voir Chez Tantie Awa').click(); await pause();
  await button('Voir la fiche complète').click(); await at('/spot/tantie-awa'); await shot('07-fiche');
  for (let i = 6; i >= 1; i--) { await button(`Afficher le média ${i}`).click(); check(await sees(`${i} / 6`), `compteur de galerie faux pour le média ${i}`); }
  for (const f of ['Avec photo', 'Récents', '5 étoiles', 'Tous']) await button(f).click();
  await button('Utile (12), avis de Aya K.').click();
  check((await button('Utile (13), avis de Aya K.').count()) === 1, 'le vote « Utile » ne compte pas');
  await button('Utile (13), avis de Aya K.').click();
  await button('Appeler, itinéraire et infos').scrollIntoViewIfNeeded(); await shot('07-fiche-bas');
  await button('Appeler, itinéraire et infos').click(); await at('/spot/tantie-awa/infos'); await shot('08-infos');
  for (const name of ['Appeler', 'WhatsApp']) { await button(name).click(); check(await sees('Spot de test : aucun numéro pour le moment.'), `pas de message après « ${name} »`); }
  await page.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; });
  await button('Y aller').click(); await pause();
  check((await page.evaluate(() => window.__opened))[0]?.includes('destination=5.3658,-3.987'), 'itinéraire incorrect depuis la fiche');
  await button('Signaler un problème').scrollIntoViewIfNeeded(); await shot('08-infos-bas');
  await button('Signaler un problème').click(); await pause(); await shot('08-signalement');
  check(await button('Envoyer le signalement').isDisabled(), 'signalement possible sans motif');
  await button('Adresse fausse').click(); await button('Envoyer le signalement').click(); await pause();
  check((await sees('Merci. Il a bien été enregistré.')) && supabase.db.reports.at(-1)?.reason === 'Adresse fausse', 'le signalement du spot n’arrive pas sur le serveur');
  await button('Compris').click(); await pause();
  await button('Retour').click(); await at('/spot/tantie-awa');
  await button('Retour').click(); await at('/liste');
  check(!(await sees('Plats phares')), 'la fiche rapide est restée ouverte');

  // Accès directs, sans historique.
  const root = new URL(page.url()).origin;
  await page.goto(`${root}/spot/grill-atchan`); await pause(); await shot('07-sans-avis');
  await page.goto(`${root}/spot/tantie-awa/infos`); await button('Retour').click(); await at('/spot/tantie-awa');
  await button('Retour').click(); await at('/accueil');
  await page.goto(`${root}/spot/inconnu`); await button('Retour à la carte').click(); await at('/accueil');
}

/** Écrans 13 à 19 et 21 à 23. */
async function compte(page, context, { button, at, shot, label }) {
  const check = (ok, message) => ok || problems.push(`[${label}] ${message}`);
  const sees = async (t) => (await page.getByText(t).locator('visible=true').count()) > 0;
  const pause = () => page.waitForTimeout(700);
  const tab = (n) => page.getByRole('tab', { name: `Onglet ${n}` }).locator('visible=true');
  const field = (name) => page.getByRole('textbox', { name, exact: true }).locator('visible=true');
  const box = (name) => page.getByRole('checkbox', { name, exact: true }).locator('visible=true');
  const root = new URL(page.url()).origin;

  // Repartir sans favoris, toujours connecté avec le compte créé au démarrage.
  await page.evaluate(() => localStorage.setItem('porchub.moi.v1', JSON.stringify({ session: '0700000001', names: { '0700000001': 'Aya' } })));
  await page.goto(`${root}/favoris`); await button('Explorer la carte').waitFor(); await pause(); await shot('21-favoris-vide');
  await button('Explorer la carte').click(); await at('/accueil');

  // Favoris et listes.
  await button('Voir Chez Tantie Awa').click(); await pause();
  await button('Ajouter aux favoris').click(); await pause();
  await box('À tester').click(); await shot('15-choix-listes');
  await button('Nouvelle liste').click(); await pause();
  await button('Créer et ajouter').click(); check(await sees('Donne un nom à ta liste.'), 'liste sans nom acceptée');
  await field('Nom de la liste').fill('Le samedi soir'); await field('Nom de la liste').press('Enter'); await pause();
  check((await box('Le samedi soir').getAttribute('aria-checked')) === 'true', 'la nouvelle liste ne contient pas le spot');
  await button('Terminé').click(); await pause(); await button('Fermer').click(); await pause();
  await tab('Favoris').click(); await at('/favoris'); await shot('15-favoris');
  await button('Liste Le samedi soir, 1 spot').click();
  await button('Modifier').click(); await shot('15-favoris-modifier');
  await button('Retirer Chez Tantie Awa').click(); await pause();
  check(await sees(/Cette liste est vide/), 'le retrait change de liste');
  await button('Supprimer cette liste').click(); await pause();
  check(await sees('À tester'), 'les listes de base ont disparu');

  // Écrire un avis : déjà connecté, on va droit au formulaire.
  supabase.db.reviews.length = 0; supabase.db.blocks.length = 0;
  await button('Voir Chez Tantie Awa').click(); await pause();
  await button('Voir la fiche complète').click(); await at('/spot/tantie-awa');
  await button('Écrire un avis').click(); await at('/spot/tantie-awa/avis'); await shot('13-avis-vide');

  // Écrire l'avis.
  await button('Publier mon avis').click(); check(await sees('Choisis d’abord ta note globale.'), 'avis publié sans note');
  await button('Note globale : 4 sur 5').click();
  for (const [c, n] of [['Goût', 5], ['Portion', 4], ['Accueil', 5], ['Prix', 3]]) await button(`${c} : ${n} sur 5`).click();
  await field('Ton commentaire').fill("Porc bien braisé, sauce piment juste comme il faut. Un peu d'attente le soir.");
  await button('Ajouter une photo').click(); await button('Ajouter une vidéo').click();
  await page.waitForTimeout(3800); await shot('13-avis');
  await button('Publier mon avis').click(); await at('/spot/tantie-awa/merci'); await shot('14-merci');
  await button('Retour au spot').click(); await at('/spot/tantie-awa');
  check((await page.getByText('Ton avis', { exact: true }).locator('visible=true').count()) === 1 && supabase.db.reviews.length === 1, 'mon avis n’apparaît pas sur la fiche ou n’est pas sur le serveur');
  await button('Modifier mon avis').scrollIntoViewIfNeeded(); await shot('07-fiche-mon-avis');

  // Signaler et bloquer l'avis d'une autre personne.
  await button('Signaler ou bloquer Moussa T.').click(); await pause(); await shot('07-options-avis');
  await button('Signaler cet avis').click(); await pause();
  await button('Faux avis').click(); await button('Envoyer le signalement').click(); await pause();
  check((await sees('Merci. Il a bien été enregistré.')) && supabase.db.reports.at(-1)?.reason === 'Faux avis', 'le signalement d’avis n’arrive pas sur le serveur');
  await button('Compris').click(); await pause();
  await button('Signaler ou bloquer Moussa T.').click(); await pause();
  await button('Bloquer Moussa T.').click(); await pause();
  check(!(await sees('Moussa T.')), 'l’avis bloqué reste visible');

  // Profil et mes avis.
  await button('Retour').click(); await at('/favoris');
  await tab('Profil').click(); await at('/profil');
  await button('Modifier mon nom').click(); await pause();
  await field('Ton prénom').fill('Aya Test'); await button('Enregistrer').click(); await pause(); await shot('18-profil');
  check(supabase.users.get('2250700000001')?.name === 'Aya Test', 'le prénom n’est pas enregistré sur le serveur');
  await page.getByRole('switch', { name: 'Mode léger' }).click();
  await tab('Liste').click(); await at('/liste'); await shot('09-liste-mode-leger');
  await tab('Profil').click(); await at('/profil');
  await page.getByRole('switch', { name: 'Mode léger' }).click();
  await button('Personnes bloquées : 1').click(); await pause();
  await button('Débloquer Moussa T.').click(); await button('Fermer').click(); await pause();
  await button('Mes avis').click(); await at('/mes-avis'); await shot('19-mes-avis');
  await button('Modifier').click(); await at('/spot/tantie-awa/avis');
  await button('Enregistrer mon avis').click(); await at('/spot/tantie-awa/merci');
  await button('Voir mes avis').click(); await at('/mes-avis');
  await button('Retour').click(); await at('/mes-avis');
  await page.goto(`${root}/profil`); await button('Aide').waitFor(); await pause();
  check(await sees('Aya Test'), 'le compte est perdu au rechargement');
  await button('Aide').click(); await at('/aide'); await button('Retour').click(); await at('/profil');
  await button('Se déconnecter').click(); await at('/connexion'); await shot('16-apres-deconnexion');
  await page.goto(`${root}/favoris`); await at('/connexion');
  // Serveur injoignable : message clair, et le bouton redevient utilisable.
  const coupe = (r) => r.abort();
  await page.route(`**:${FAKE_PORT}/auth/v1/token**`, coupe); await page.route(`**:${FAKE_PORT}/functions/v1/**`, coupe);
  await field('Ton prénom').fill('Aya Test');
  await field('Ton numéro WhatsApp').fill('0700000001'); await field('Confirme ton numéro WhatsApp').fill('0700000001');
  await button('C’est parti').click(); await page.waitForTimeout(2500);
  check(await sees(/Pas de réponse du serveur/), 'pas de message quand le serveur ne répond pas');
  await shot('16-refus');
  await page.unroute(`**:${FAKE_PORT}/auth/v1/token**`, coupe); await page.unroute(`**:${FAKE_PORT}/functions/v1/**`, coupe);
  // Même téléphone : on retrouve son compte, sans mot de passe ni code.
  await button('C’est parti').click(); await page.waitForURL((u) => u.pathname !== '/connexion', { timeout: 8000 }).catch(() => {}); await pause();
  await page.goto(`${root}/profil`); await button('Aide').waitFor(); await pause();
  check(supabase.users.size === 1, 'le même numéro a créé un second compte');
  check(await sees('Aya Test'), 'le prénom n’est pas relu depuis le serveur');
  await button('Supprimer mon compte').click(); await pause(); await shot('18-suppression');
  await button('Supprimer définitivement').click(); await at('/connexion');
  check(supabase.users.size === 0, 'le compte existe encore sur le serveur');
  // Nouveau compte pour la suite (même téléphone, même numéro : possible une fois l'ancien supprimé).
  await field('Ton prénom').fill('Aya'); await field('Ton numéro WhatsApp').fill('0700000001'); await field('Confirme ton numéro WhatsApp').fill('0700000001');
  await button('C’est parti').click(); await page.waitForURL((u) => u.pathname !== '/connexion', { timeout: 8000 }).catch(() => {}); await pause();
  check(supabase.users.size === 1, 'impossible de recréer un compte après suppression');

  // Commune, localisation refusée, hors connexion.
  await page.goto(`${root}/localisation-refusee`); await button('Ouvrir les réglages').waitFor(); await pause(); await shot('23-localisation');
  await button('Ouvrir les réglages').click();
  await button('Choisir ma commune').click(); await at('/onboarding/commune');
  await button('Cocody').click(); await button("C'est parti").click(); await at('/accueil');
  for (const name of ['Voir Chez Tantie Awa']) { await button(name).click(); await pause(); await button('Fermer').click(); await pause(); }
  await context.setOffline(true); await pause(); await shot('22-hors-connexion');
  check(await sees('Tu es hors connexion.'), 'la coupure réseau n’est pas détectée');
  await button('Réessayer').click(); await pause();
  check(await sees('Toujours pas de réseau.'), 'pas de message après « Réessayer » hors connexion');
  await button('Voir Chez Tantie Awa').last().click(); await pause();
  check((await button('Voir la fiche complète').count()) === 0, 'fiche complète proposée hors connexion');
  await button('Fermer').click(); await pause();
  await context.setOffline(false); await pause();
  check(!(await sees('Tu es hors connexion.')), 'l’écran hors connexion reste après le retour du réseau');
}

/** Trois « téléphones » : ce que l'un publie, les autres le voient (ou pas, s'ils bloquent). */
async function partage(viewport, label) {
  const check = (ok, message) => ok || problems.push(`[${label}] partage : ${message}`);
  supabase.users.clear();
  supabase.db.reviews.length = 0; supabase.db.blocks.length = 0; supabase.db.libraries.clear(); supabase.db.reports.length = 0;

  const phone = async () => {
    const context = await browser.newContext({ ...SCALE, viewport }); await presentable(context);
    await context.route(/\.supabase\.co/, (r) => { problems.push(`[${label}] requête vers un vrai projet Supabase`); return r.abort(); });
    const page = await context.newPage();
    // 19 h à Abidjan, et l'horloge avance ensuite normalement (un temps figé bloquerait les animations).
  await page.clock.install({ time: new Date('2026-11-26T19:00:00Z') });
    page.on('pageerror', (e) => problems.push(`[${label}] partage : erreur JS ${e.message}`));
    page.on('console', (m) => noisy(m) && problems.push(`[${label}] partage : console ${m.text()}`));
    const button = (name) => page.getByRole('button', { name, exact: true }).locator('visible=true');
    const field = (name) => page.getByLabel(name, { exact: true }).locator('visible=true');
    const pause = (ms = 900) => page.waitForTimeout(ms);
    const sees = async (t) => (await page.getByText(t).locator('visible=true').count()) > 0;
    const go = async (path) => { await page.goto(`${server.url}${path}`); await pause(1500); };
    const signUp = async (name, number) => {
      await field('Ton prénom').fill(name);
      await field('Ton numéro WhatsApp').fill(number);
      await field('Confirme ton numéro WhatsApp').fill(number);
      await button('C’est parti').click(); await pause(1500);
    };
    const account = async (name, number) => {
      await go('/connexion');
      await signUp(name, number);
      await page.waitForURL((u) => u.pathname !== '/connexion', { timeout: 8000 });
      await go('/profil');
    };
    return { context, page, button, field, pause, sees, go, account, signUp };
  };

  // Téléphone 1 : Awa crée son compte, garde un favori, puis publie un avis.
  const one = await phone();
  await one.account('Awa', '0700000021');
  const idA = supabase.users.get('2250700000021')?.id;
  await one.go('/spot/tantie-awa');
  await one.button('Ajouter aux favoris').click(); await one.pause();
  await one.page.getByRole('checkbox', { name: 'Mes préférés' }).click(); await one.button('Terminé').click(); await one.pause(1500);
  check(supabase.db.libraries.get(idA)?.[1].spotIds.includes('tantie-awa'), 'le favori n’est pas envoyé au serveur');
  await one.go('/profil');
  await one.button('Modifier mon nom').click(); await one.pause();
  await one.field('Ton prénom').fill('Awa Test'); await one.button('Enregistrer').click(); await one.pause();
  await one.go('/spot/tantie-awa/avis');
  await one.button('Note globale : 2 sur 5').click();
  await one.field('Ton commentaire').fill('Avis partagé entre téléphones');
  await one.button('Publier mon avis').dblclick(); await one.pause(1500);
  check(supabase.db.reviews.length === 1, `${supabase.db.reviews.length} avis sur le serveur après un double toucher`);
  await one.button('Retour au spot').click(); await one.pause(1500);
  check(await one.sees('215 avis'), 'le nombre d’avis du spot n’est pas mis à jour');
  // Ajout une fois connectée : envoyé tout seul.
  await one.go('/spot/chez-nanan');
  await one.button('Ajouter aux favoris').click(); await one.pause();
  await one.page.getByRole('checkbox', { name: 'À tester' }).click(); await one.button('Terminé').click(); await one.pause(1500);
  check(supabase.db.libraries.get(idA)?.[0].spotIds.includes('chez-nanan'), 'un nouveau favori n’est pas envoyé');

  // Téléphone 2 : Moussa signale, puis bloque.
  const two = await phone();
  await two.go('/spot/tantie-awa');
  check(new URL(two.page.url()).pathname === '/connexion', 'la fiche s’ouvre sans compte');
  await two.account('Moussa', '0700000022');
  await two.go('/spot/tantie-awa');
  check((await two.sees('Avis partagé entre téléphones')) && (await two.sees('Awa Test')), 'le visiteur ne voit pas l’avis publié');
  await two.page.screenshot({ path: `${DIR}/${label}-07-avis-en-ligne.png` });
  await two.button('Signaler ou bloquer Awa Test').click(); await two.pause();
  await two.button('Signaler cet avis').click(); await two.button('Faux avis').click(); await two.button('Envoyer le signalement').click(); await two.pause();
  check((await two.sees('Merci. Il a bien été enregistré.')) && supabase.db.reports.length === 1 && supabase.db.reports[0].review_id === supabase.db.reviews[0]?.id, 'le signalement n’arrive pas sur le serveur');
  await two.go('/spot/tantie-awa');
  await two.button('Signaler ou bloquer Awa Test').click(); await two.pause();
  await two.button('Bloquer Awa Test').click(); await two.pause(1500);
  check(!(await two.sees('Avis partagé entre téléphones')), 'l’avis bloqué reste visible');
  check(supabase.db.blocks.length === 1, 'le blocage n’est pas enregistré en ligne');
  await two.go('/spot/tantie-awa');
  check(!(await two.sees('Avis partagé entre téléphones')), 'le blocage est perdu au rechargement');
  await two.go('/favoris');
  check(await two.sees('Rien ici pour l’instant.'), 'un autre compte voit des favoris qui ne sont pas à lui');

  // Téléphone 3 : Awa change de téléphone. Son numéro est refusé tant que l'équipe ne lui a pas donné de code.
  const three = await phone();
  await three.go('/connexion');
  await three.signUp('Awa', '0700000021');
  check(await three.sees('Ce numéro a déjà un compte, sur un autre téléphone.'), 'un autre téléphone prend le compte d’Awa sans code');
  await three.page.screenshot({ path: `${DIR}/${label}-16-autre-telephone.png` });
  await three.button('J’ai un code de récupération').click(); await three.pause();
  await three.field('Code de récupération').fill('111111'); await three.button('Récupérer mon compte').click(); await three.pause(1500);
  check(await three.sees(/Code de récupération incorrect|expiré/), 'un faux code de récupération est accepté');
  supabase.users.get('2250700000021').recup = '482913'; // donné par l'équipe depuis l'admin
  await three.field('Code de récupération').fill('482913'); await three.button('Récupérer mon compte').click(); await three.pause(1500);
  await three.go('/profil');
  check((await three.button('1 avis').count()) === 1 && (await three.button('2 favoris').count()) === 1, 'avis ou favoris non retrouvés sur un autre téléphone');
  await three.go('/mes-avis');
  check(await three.sees('Avis partagé entre téléphones'), '« Mes avis » ne vient pas du serveur');
  await three.button('Supprimer').click(); await three.pause(); await three.button('Supprimer l’avis').click(); await three.pause(1500);
  check(supabase.db.reviews.length === 0, 'l’avis supprimé reste sur le serveur');
  await three.go('/profil');
  await three.button('Se déconnecter').click(); await three.pause(1500);
  await three.go('/favoris');
  check(new URL(three.page.url()).pathname === '/connexion', 'les favoris restent ouverts après déconnexion');
  check(supabase.db.libraries.get(idA)?.some((l) => l.spotIds.length), 'la déconnexion a effacé les favoris en ligne');

  for (const device of [one, two, three]) await device.context.close();
}

/** Un vendeur inscrit son spot ; après approbation, les clients le voient. */
async function vendeur(viewport, label) {
  const check = (ok, message) => ok || problems.push(`[${label}] vendeur : ${message}`);
  supabase.users.clear();
  supabase.db.vendorSpots = []; supabase.db.reviews.length = 0; supabase.db.libraries.clear();

  const context = await browser.newContext({ ...SCALE, viewport, permissions: ['geolocation'], geolocation: { latitude: 5.35, longitude: -3.99 } }); await presentable(context);
  await context.route(/\.supabase\.co/, (r) => { problems.push(`[${label}] requête vers un vrai projet Supabase`); return r.abort(); });
  // Notifications du navigateur remplacées : le robot note ce qui serait affiché.
  await context.addInitScript(() => {
    window.alertes = [];
    window.Notification = class {
      static get permission() { return localStorage.getItem('robot.alertes') ?? 'default'; }
      static async requestPermission() { localStorage.setItem('robot.alertes', 'granted'); return 'granted'; }
      constructor(title, options) { this.title = title; this.body = options?.body; window.alertes.push(this); }
    };
  });
  const page = await context.newPage();
  // 19 h à Abidjan, et l'horloge avance ensuite normalement (un temps figé bloquerait les animations).
  await page.clock.install({ time: new Date('2026-11-26T19:00:00Z') });
  page.on('pageerror', (e) => problems.push(`[${label}] vendeur : erreur JS ${e.message}`));
  page.on('console', (m) => noisy(m) && problems.push(`[${label}] vendeur : console ${m.text()}`));
  const button = (name) => page.getByRole('button', { name, exact: true }).locator('visible=true');
  const field = (name) => page.getByLabel(name, { exact: true }).locator('visible=true');
  const pause = (ms = 800) => page.waitForTimeout(ms);
  const sees = async (t) => (await page.getByText(t).locator('visible=true').count()) > 0;
  const go = async (path) => { await page.goto(`${server.url}${path}`); await pause(1500); };
  const at = async (path) => {
    await page.waitForURL((u) => u.pathname === path, { timeout: 8000 }).catch(() => problems.push(`[${label}] vendeur : attendu ${path}, obtenu ${new URL(page.url()).pathname}`));
    await pause();
  };
  const shot = async (name) => {
    await page.screenshot({ path: `${DIR}/${label}-${name}.png` });
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (wide > 0) problems.push(`[${label}] ${name} : débordement horizontal de ${wide}px`);
    const dialog = page.getByRole('dialog').locator('visible=true');
    const scope = (await dialog.count()) ? dialog.last() : page;
    for (const b of await scope.getByRole('button').locator('visible=true').all()) {
      await b.scrollIntoViewIfNeeded();
      const box = await b.boundingBox();
      const id = await b.getAttribute('aria-label');
      if (box.height < 43.5 || box.width < 43.5) problems.push(`[${label}] ${name} : « ${id} » trop petit (${Math.round(box.width)}×${Math.round(box.height)})`);
      if (box.x < 0 || box.x + box.width > viewport.width + 1) problems.push(`[${label}] ${name} : « ${id} » sort de l'écran`);
      if (await b.isDisabled()) continue;
      try { await b.click({ trial: true, timeout: 2000 }); } catch { problems.push(`[${label}] ${name} : « ${id} » non cliquable`); }
    }
    await page.evaluate(() => document.querySelectorAll('*').forEach((e) => (e.scrollTop = 0)));
  };

  // Espace vendeur, sans compte client : il a sa propre inscription (numéro + code à 4 chiffres).
  await go('/vendeur'); await shot('v01-presentation');
  await button('Inscrire mon spot').click(); await at('/vendeur/compte');
  await button('Retour').click(); await at('/vendeur');
  await button('Inscrire mon spot').click(); await at('/vendeur/compte'); await shot('v02-compte');
  await button('Créer mon compte').click(); await pause(300);
  check(await sees('Écris ton prénom.'), 'un prénom vide passe');
  await field('Ton prénom').fill('Koffi');
  await field('Ton numéro WhatsApp').fill('0700000033'); await field('Confirme ton numéro WhatsApp').fill('0700000033');
  await field('Choisis ton code à 4 chiffres').fill('1234'); await field('Confirme ton code').fill('1234');
  await button('Créer mon compte').click(); await pause(300);
  check(await sees(/trop facile/), 'le code 1234 est accepté');
  await field('Choisis ton code à 4 chiffres').fill('4827'); await field('Confirme ton code').fill('4872');
  await button('Créer mon compte').click(); await pause(300);
  check(await sees('Les deux codes ne sont pas pareils.'), 'deux codes différents passent');
  check(supabase.users.size === 0, 'un compte vendeur est créé malgré une erreur');
  await field('Confirme ton code').fill('4827'); await shot('v02-code');
  await button('Créer mon compte').dblclick(); await at('/vendeur/spot');
  const koffi = supabase.users.get('2250700000033');
  check(supabase.users.size === 1 && koffi?.pin === '4827' && koffi.password !== '4827', `compte vendeur mal créé : ${JSON.stringify(koffi)}`);

  await button('Suivant').click(); await pause(300);
  check(await sees('Écris le nom de ton spot.'), 'un nom vide passe');
  await field('Nom du spot').fill(VENDOR);
  await button('Choisir la commune').click(); await pause();
  await shot('v04-communes');
  await button('Cocody').click(); await pause();
  await field('Adresse').fill('Rue des Jardins, Deux Plateaux');
  await field('Repère (facultatif)').fill('En face de la pharmacie');
  await field('Numéro pour les clients (facultatif)').fill('0500000044');
  await shot('v04-infos');
  await button('Suivant').click(); await at('/vendeur/menu');
  // Le plat principal est obligatoire ; le reste du menu se passe.
  await button('Suivant').click(); await pause(300);
  check(await sees('Écris le nom de ton plat principal.'), 'un plat principal vide passe');
  await field('Nom du plat').fill('Porc braisé');
  await button('Suivant').click(); await pause(300);
  check(await sees(/Écris le prix de ton plat principal/), 'un plat principal sans prix passe');
  await field('Prix du plat (en F)').fill('3500');
  await shot('v04b-plat');
  await button('Suivant').click(); await at('/vendeur/menu-suite');
  check((await button('Passer').count()) === 1, 'l’étape du reste du menu ne propose pas de passer');
  await button('Ajouter un accompagnement').click(); await pause();
  await field('Nom de l’accompagnement').fill('Alloco');
  await field('Prix (F)').fill('500');
  await button('Ajouter').click(); await pause();
  check(await sees('Alloco'), 'l’accompagnement n’est pas ajouté');
  await shot('v04c-menu');
  await button('Suivant').click(); await at('/vendeur/horaires'); await shot('v05-horaires');
  await button('Vendredi : 11 h – 1 h').click(); await pause();
  await button('Fermeture : une heure plus tard').click();
  await shot('v05-heure');
  await button('Terminé').click(); await pause();
  check((await button('Vendredi : 11 h – 2 h').count()) === 1, 'l’heure de fermeture ne change pas');
  await page.getByRole('switch', { name: 'Dimanche ouvert' }).click(); await pause(300);
  check((await button('Dimanche : 11 h – 23 h').count()) === 1, 'le dimanche ne s’ouvre pas');
  await button('Suivant').dblclick(); await at('/vendeur/service');
  // Un double toucher ne doit pas empiler deux écrans.
  await button('Retour').click(); await at('/vendeur/horaires');
  await button('Suivant').click(); await at('/vendeur/service');
  await button('Lounge & bar-grill').click(); await button('À emporter').click();
  await shot('v06-service');
  await button('Suivant').click(); await at('/vendeur/prix');
  await field('De (en F)').fill('9000'); await field('À (en F)').fill('2000');
  await button('Suivant').click(); await pause(300);
  check(await sees('Le premier prix doit être le plus petit.'), 'des prix inversés passent');
  await button('2 000 – 5 000 F').click();
  await shot('v07-prix');

  // Fermer puis rouvrir : la saisie est gardée.
  await go('/vendeur/spot');
  check((await field('Nom du spot').inputValue()) === VENDOR, 'la saisie est perdue au rechargement');
  await go('/vendeur/prix');
  await button('Suivant').click(); await at('/vendeur/position'); await shot('v08-carte');
  await button('Envoyer mon spot').click(); await pause(300);
  check((await sees('Déplace la carte pour placer ton spot.')) && supabase.db.vendorSpots.length === 0, 'un spot non placé est envoyé');
  const map = page.getByTestId('carte-placement').locator('visible=true');
  const area = await map.boundingBox();
  await map.click({ position: { x: area.width * 0.3, y: area.height * 0.75 } }); await pause(400);
  await button('Utiliser ma position').click(); await pause(1500);
  await shot('v08-placee');
  await button('Envoyer mon spot').dblclick(); await at('/vendeur/mon-spot'); await pause(800);
  const sent = supabase.db.vendorSpots[0];
  check(supabase.db.vendorSpots.length === 1, `${supabase.db.vendorSpots.length} spots envoyés après un double toucher`);
  check(sent?.name === VENDOR && sent.phone === '+2250500000044' && sent.hours[5].close === 26 && sent.takeaway === true && sent.price_max === 5000 && Math.abs(sent.latitude - 5.35) < 0.001
    && JSON.stringify(sent.menu) === JSON.stringify([{ name: 'Porc braisé', price: 3500 }, { name: 'Alloco', price: 500, kind: 'accompagnement' }]), `informations envoyées incorrectes : ${JSON.stringify(sent)}`);
  check(await sees('Bravo, c’est envoyé !'), 'pas de confirmation d’envoi');
  await shot('v-envoye');
  await button('Retour').click(); await at('/profil');
  await go('/liste');
  check(!(await sees(VENDOR)), 'un spot non approuvé est visible');

  // Refus, correction, renvoi.
  sent.refusal = 'Adresse à préciser';
  await go('/vendeur');
  await button('Voir mon spot').click(); await at('/vendeur/mon-spot');
  check(await sees('Adresse à préciser'), 'la raison du refus n’est pas affichée');
  await shot('v-refuse');
  await button('Corriger et renvoyer').click(); await at('/vendeur/spot');
  await field('Adresse').fill('Rue des Jardins, lot 12');
  for (const next of ['/vendeur/menu', '/vendeur/menu-suite', '/vendeur/horaires', '/vendeur/service', '/vendeur/prix', '/vendeur/position']) { await button('Suivant').click(); await at(next); }
  await button('Envoyer mon spot').click(); await at('/vendeur/mon-spot'); await pause(800);
  check(supabase.db.vendorSpots.length === 1 && supabase.db.vendorSpots[0].address === 'Rue des Jardins, lot 12' && supabase.db.vendorSpots[0].refusal === '' && supabase.db.vendorSpots[0].menu?.length === 2, 'la correction n’est pas enregistrée');

  // Approbation (dans la vraie vie : Table Editor).
  supabase.db.vendorSpots[0].published = true;
  await go('/vendeur/mon-spot');
  check(await sees('Ton spot est en ligne !'), 'la mise en ligne n’est pas annoncée');
  await shot('v-en-ligne');
  await button('Voir ma fiche').click(); await pause(1500);
  check((await sees(VENDOR)) && (await sees('Pas encore de photo ni de vidéo')), 'la fiche du nouveau spot est incorrecte');
  await shot('v-fiche');
  await button('Appeler, itinéraire et infos').click(); await pause();
  check(await sees('+225\u00a005\u00a000\u00a000\u00a000\u00a044'), 'le numéro pour les clients manque ou est mal présenté');
  await go('/liste');
  check((await sees(VENDOR)) && (await sees('Nouveau')), 'le spot approuvé manque dans la liste');
  await gestion();
  await context.close();
  // Les scénarios suivants comptent les spots d'essai : on retire celui du robot.
  supabase.db.vendorSpots = [];
  supabase.db.events = [];
  supabase.db.videos = [];
  supabase.db.files.clear();
  supabase.db.reviews = supabase.db.reviews.filter((r) => !r.spot_id.startsWith('v-'));
  supabase.users.clear();

  /** Une vraie petite vidéo MP4, fabriquée par Chrome (aucun outil à installer). */
  async function clip(seconds) {
    const maker = await context.newPage();
    await maker.goto(`${server.url}/etats`);
    const base64 = await maker.evaluate(async (ms) => {
      const canvas = document.createElement('canvas');
      canvas.width = 180; canvas.height = 320;
      const pen = canvas.getContext('2d');
      let frame = 0;
      const paint = setInterval(() => { pen.fillStyle = frame++ % 2 ? '#F96A1B' : '#3A1A14'; pen.fillRect(0, 0, 180, 320); }, 100);
      const recorder = new MediaRecorder(canvas.captureStream(10), { mimeType: 'video/mp4' });
      const parts = [];
      recorder.ondataavailable = (e) => parts.push(e.data);
      const done = new Promise((resolve) => (recorder.onstop = resolve));
      recorder.start();
      await new Promise((resolve) => setTimeout(resolve, ms));
      recorder.stop(); await done; clearInterval(paint);
      const bytes = new Uint8Array(await new Blob(parts).arrayBuffer());
      let text = '';
      for (const b of bytes) text += String.fromCharCode(b);
      return btoa(text);
    }, seconds * 1000);
    await maker.close();
    return { name: 'essai.mp4', mimeType: 'video/mp4', buffer: Buffer.from(base64, 'base64') };
  }

  /** Vendeur 09 à 12, 17, 31 et 32. */
  async function videos() {
    const file = await clip(6.5);
    const importFile = async () => {
      const chooser = page.waitForEvent('filechooser', { timeout: 8000 });
      await button('Importer une vidéo').click();
      await (await chooser).setFiles(file);
    };
    await button('Vidéos : 0 publiée').click(); await at('/vendeur/video/galerie');
    check(await sees('Pas encore de vidéo'), 'la galerie vide n’est pas expliquée');
    await shot('v17-vide');
    await button('Ajouter une vidéo').click(); await at('/vendeur/video/guide'); await shot('v09-guide');
    await button('Filmer maintenant').click(); await at('/vendeur/video/filmer');
    check(await sees('Filmer n’est possible que sur téléphone'), 'l’écran caméra web est incorrect');
    await button('Retour').click(); await at('/vendeur/video/guide');

    for (const [i, caption] of ['Porc braisé du jour, 3 500 F', 'Le grill du soir'].entries()) {
      if (i) { await button('Ajouter une vidéo').click(); await at('/vendeur/video/guide'); }
      await importFile(); await at('/vendeur/video/verifier'); await pause(2500);
      await shot('v11-verifier');
      await button('Voir l’aperçu').click(); await at('/vendeur/video/apercu'); await pause(1200);
      await field('Légende (facultatif)').fill(caption);
      await shot('v12-apercu');
      await button('Envoyer la vidéo').dblclick(); await at('/vendeur/video/statut'); await pause(800);
      check(await sees('On regarde ta vidéo.'), 'le suivi de la vidéo manque');
      await shot('v31-validation');
      await button('Voir ma galerie').click(); await at('/vendeur/video/galerie'); await pause(800);
    }
    const mine = () => supabase.db.videos.filter((v) => v.spot_id === spot_id());
    const spot_id = () => supabase.db.vendorSpots[0].id;
    check(mine().length === 2 && supabase.db.files.size === 2 && mine().every((v) => v.status === 'pending' && v.duration >= 5 && v.duration <= 30), `vidéos envoyées incorrectes : ${JSON.stringify(mine())} (${supabase.db.files.size} fichiers)`);
    const sent = supabase.db.files.get(mine()[0].path);
    check(sent?.bytes.length === file.buffer.length && sent.type === 'video/mp4', `le fichier reçu diffère : ${sent?.bytes.length} octets, ${sent?.type}`);

    await button('Descendre la vidéo 1').click();
    await button('Enregistrer l’ordre').click(); await pause(1500);
    check(mine()[0].caption === 'Le grill du soir', 'l’ordre des vidéos n’est pas enregistré');

    // Modération (dans la vraie vie : Table Editor) : une acceptée, une refusée.
    Object.assign(mine()[0], { status: 'approved', reviewed_at: '2026-11-26T18:30:00Z' });
    Object.assign(mine()[1], { status: 'refused', refusal: 'la vidéo est trop sombre', reviewed_at: '2026-11-26T18:40:00Z' });
    await go('/vendeur/video/galerie');
    check((await sees('Publiée')) && (await sees('Refusée')) && (await sees('Vidéo principale')), 'les décisions n’apparaissent pas');
    await shot('v17-galerie');
    await button('Refusée, détails de la vidéo 2').click(); await at('/vendeur/video/statut');
    check(await sees('Raison : la vidéo est trop sombre'), 'la raison du refus manque');
    await shot('v32-refusee');
    await button('Voir ma galerie').click(); await at('/vendeur/video/galerie'); await pause(800);
    await button('Regarder la vidéo 1').click(); await pause(2000);
    await shot('v17-lecture');
    const players = await page.locator('video').evaluateAll((l) => l.map((v) => ({ time: v.currentTime, paused: v.paused, error: v.error?.code ?? null, wide: Math.round(v.getBoundingClientRect().width), box: Math.round(v.parentElement.getBoundingClientRect().width) })));
    check(players.some((v) => v.time > 0 && v.wide >= v.box - 1), `la vidéo ne se lit pas ou ne remplit pas son cadre : ${JSON.stringify(players)}`);
    await button('Fermer').click(); await pause();

    await go(`/spot/${spot_id()}`); await pause(1500);
    check((await sees('Le grill du soir')) && !(await sees('Pas encore de photo ni de vidéo')) && (await page.locator('video').locator('visible=true').count()) === 1, 'le client ne voit pas la vidéo publiée');
    check(!(await sees('Porc braisé du jour, 3 500 F')), 'une vidéo refusée est visible par le client');
    await shot('v-client-video');
    check(await page.locator('video').locator('visible=true').evaluate((v) => !v.paused && v.muted && v.currentTime > 0), 'la vidéo du client ne démarre pas seule et sans le son');

    await go('/vendeur/video/galerie');
    await button('Retirer la vidéo 2').click(); await pause(); await shot('v17-retirer');
    await button('Oui, la retirer').click(); await pause(1500);
    check(mine().length === 1 && supabase.db.files.size === 1, 'la vidéo retirée ou son fichier restent là');
    await go('/vendeur/gestion/fiche');
    check((await button('Vidéos : 1 publiée').count()) === 1, 'le compteur de vidéos est faux');
    await go('/vendeur/gestion');
  }

  /** Vendeur 13 à 36 : gestion du spot, puis vérification côté client. */
  async function gestion() {
    const spot = supabase.db.vendorSpots[0];
    const owner = spot.owner;
    const tab = (name) => page.getByRole('tab', { name: `Onglet ${name}` }).locator('visible=true');
    const toggle = (name) => page.getByRole('switch', { name, exact: true }).locator('visible=true');
    // Un client a laissé deux avis (le second avec un autre compte).
    const review = (n, stars, text) => ({ id: `00000000-0000-4000-8000-9000000000${n}`, spot_id: spot.id, user_id: `client-${n}`, commune: 'Cocody', stars, body: text, updated_at: '2026-11-26T17:00:00Z' });
    supabase.db.reviews.push(review(11, 5, 'Le porc braisé est tendre et bien assaisonné. Compte 20 minutes d’attente le samedi.'), review(12, 2, 'Portion petite pour le prix et service lent.'));

    await go('/vendeur/mon-spot');
    await button('Gérer mon spot').click(); await at('/vendeur/gestion');
    check(await sees('2 avis · +2 cette semaine'), 'les avis manquent au tableau de bord');
    await shot('v13-tableau');
    await button('30 jours').click(); await pause(300);
    check(await sees(/^7 j : /), 'la bascule 7 / 30 jours ne change rien');

    await tab('Ma fiche').click(); await at('/vendeur/gestion/fiche'); await shot('v14-fiche');
    check(await sees('Ouvert jusqu’à 23 h'), 'état du jour incorrect');
    await toggle('Spot ouvert').click(); await pause(1500);
    check((await sees('Fermé aujourd’hui')) && spot.closed_until === '2026-11-26', 'la fermeture du jour n’est pas enregistrée');
    await shot('v14-ferme');
    await toggle('Spot ouvert').click(); await pause(1500);
    check(!spot.closed_until, 'la réouverture n’est pas enregistrée');

    await button('Téléphone et WhatsApp : 05 00 00 00 44').click(); await pause();
    await field('Numéro (facultatif)').fill('0500000055');
    await shot('v14-numero');
    await button('Enregistrer le numéro').click(); await pause(1500);
    check(spot.phone === '+2250500000055', `numéro non enregistré : ${spot.phone}`);

    await button('Horaires').click(); await at('/vendeur/gestion/horaires'); await shot('v15-horaires');
    await toggle('Lundi ouvert').click();
    await button('Fermeture exceptionnelle').click(); await pause(); await shot('v15-fermeture');
    await button('1 semaine').click(); await pause(1500);
    check(spot.closed_until === '2026-12-02', `fermeture exceptionnelle incorrecte : ${spot.closed_until}`);
    await button('Fermeture exceptionnelle').click(); await pause();
    await button('Annuler la fermeture').click(); await pause(1500);
    await button('Enregistrer').click(); await at('/vendeur/gestion/fiche');
    check(spot.hours[1] === null, 'les horaires ne sont pas enregistrés');

    await button('Menu et prix : 1 plat').click(); await at('/vendeur/gestion/menu');
    await button('Ajouter un plat').click(); await pause();
    await field('Nom du plat').fill('Côtes grillées');
    await field('Prix (F)').fill('3000');
    await shot('v16-plat');
    await button('Ajouter').click(); await pause();
    await button('Choisir Côtes grillées comme plat phare').click();
    // Menu complet : une boisson avec son format, à côté des plats.
    await button('Ajouter une boisson').click(); await pause();
    await button('Choisir Vody').click();
    await field('Prix (F)').fill('500');
    await field('Format (facultatif)').fill('33 cl');
    await shot('v16-boisson');
    await button('Ajouter').click(); await pause();
    await shot('v16-menu');
    await button('Enregistrer').click(); await at('/vendeur/gestion/fiche');
    check(spot.dishes[0]?.name === 'Côtes grillées' && spot.menu?.length === 3 && spot.menu[2].kind === 'boisson' && spot.dishes.length === 2, `menu non enregistré : ${JSON.stringify(spot.menu)}`);

    await videos();
    await tab('Ma fiche').click(); await at('/vendeur/gestion/fiche');

    await button(`Nom, commune, adresse : ${VENDOR}`).click(); await at('/vendeur/gestion/coordonnees');
    await field('Nom du spot').fill('Lounge Rebaptisé');
    await shot('v-coordonnees');
    await button('Envoyer pour vérification').click(); await at('/vendeur/gestion/fiche');
    check(spot.pending_identity?.name === 'Lounge Rebaptisé' && spot.name === VENDOR, 'le changement de nom doit attendre la vérification');
    check(await sees('En vérification'), 'l’attente de vérification n’est pas signalée');

    await tab('Avis').click(); await at('/vendeur/gestion/avis'); await shot('v18-avis');
    await button('3 et moins').click(); await pause(300);
    check(!(await sees(/porc braisé est tendre/)), 'le filtre des avis ne marche pas');
    await button('Tous').click(); await pause(300);
    await button('Répondre').first().click(); await at('/vendeur/gestion/repondre');
    await button('Merci pour ton avis !').click();
    await shot('v19-reponse');
    await button('Publier la réponse').dblclick(); await at('/vendeur/gestion/avis');
    check(supabase.db.reviews.filter((r) => r.reply === 'Merci pour ton avis !').length === 1 && (await sees(`Réponse de ${VENDOR}`)), 'la réponse n’est pas publiée');
    await shot('v18-avec-reponse');
    const reports = supabase.db.reports.length;
    await page.getByRole('button', { name: /^Signaler l’avis de/ }).locator('visible=true').nth(1).click(); await at('/vendeur/gestion/signaler');
    await page.getByRole('radio', { name: 'Insultes ou propos choquants' }).click();
    await shot('v20-signaler');
    await button('Envoyer le signalement').click(); await pause(1500);
    check(supabase.db.reports.length === reports + 1 && supabase.db.reports.at(-1).reason === 'Propos insultants' && (await sees('Signalement envoyé')), 'le signalement n’arrive pas');
    await button('Retour aux avis').click(); await at('/vendeur/gestion/avis');

    await tab('Compte').click(); await at('/vendeur/gestion/compte'); await shot('v33-compte');
    await button('Notifications : 4').click(); await at('/vendeur/gestion/notifications'); await shot('v34-notifications');
    await button('Retour').click(); await at('/vendeur/gestion/compte');
    check((await button('Notifications').count()) === 1, 'les notifications restent non lues');
    await button('Aide et contact').click(); await at('/vendeur/gestion/aide');
    check((await button(/Appeler le/).count()) === 1, 'le bouton d’appel du support manque');
    await button('Comment changer mes horaires ?').click(); await shot('v35-aide');
    await button('Retour').click(); await at('/vendeur/gestion/compte');
    await button('Conditions et confidentialité').click(); await at('/vendeur/gestion/conditions'); await shot('v36-conditions');
    await button('Retour').click(); await at('/vendeur/gestion/compte');

    // Un client voit les changements ; ses gestes sont comptés.
    supabase.db.vendorSpots[0].closed_until = '2026-11-26';
    await button('Se déconnecter').click(); await pause();
    await button('Oui, me déconnecter').click(); await at('/connexion'); await pause(1000);
    await field('Ton prénom').fill('Mariam');
    await field('Ton numéro WhatsApp').fill('0700000045'); await field('Confirme ton numéro WhatsApp').fill('0700000045');
    await button('C’est parti').click(); await pause(1500);
    await go(`/spot/${spot.id}`);
    check((await sees('Merci pour ton avis !')) && (await sees('Fermé')), 'le client ne voit pas la réponse ou la fermeture');
    check((await sees('3,5')) && (await page.getByLabel('5 étoiles : 50 %').count()) === 1 && (await page.getByLabel('2 étoiles : 50 %').count()) === 1, 'la note ou la répartition des avis du vrai spot est fausse');
    await shot('v-client-fiche');
    check((await sees('Fermé exceptionnellement')) && (await sees('Côtes grillées')), 'le client ne voit pas la fermeture ou le menu');
    check((await sees('Boissons')) && (await sees('Vody')) && (await sees('33 cl')), 'le client ne voit pas la boisson et son format');
    await shot('v-client-infos');
    check(supabase.db.events.some((e) => e.kind === 'view'), 'la vue du client n’est pas comptée');
    supabase.db.vendorSpots[0].closed_until = null;

    // Retour du vendeur (le client a rendu le téléphone) : un code faux, puis le bon.
    await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('porchub.moi') || k.startsWith('sb-')).forEach((k) => localStorage.removeItem(k)));
    await go('/vendeur/compte?mode=connexion');
    await field('Ton numéro WhatsApp').fill('0700000033');
    await field('Ton code à 4 chiffres').fill('0001');
    await button('Me connecter').click(); await pause(1200);
    check(await sees('Code incorrect. Encore 4 essais.'), 'un code vendeur faux est accepté ou mal expliqué');
    await shot('v-connexion-code-faux');
    await field('Ton code à 4 chiffres').fill('4827');
    await button('Me connecter').click(); await pause(1500);
    await go('/vendeur/gestion');
    check(supabase.db.vendorSpots[0].owner === owner && (await page.getByLabel('Vues : 1 sur 7 jours').count()) === 1, 'les chiffres du vendeur ne bougent pas');
    await shot('v13-avec-vue');

    // Plusieurs spots sur le même compte : un deuxième, en vérification ; on passe de l'un à l'autre.
    check(!(await sees('Changer de spot')), 'avec un seul spot, « Changer de spot » ne doit pas s’afficher');
    supabase.db.vendorSpots.push({ ...spot, id: 'v-second', name: 'Deuxième spot', commune: 'Marcory', published: false, refusal: '' });
    await go('/vendeur/spots');
    check((await sees(spot.name)) && (await sees('Deuxième spot')) && (await sees('Marcory · En vérification')) && (await sees('Affiché')), 'la liste « Mes spots » est fausse');
    await shot('v-mes-spots');
    await page.getByRole('button', { name: /Deuxième spot/ }).click(); await at('/vendeur/mon-spot');
    check((await sees('Deuxième spot')) && (await sees('En attente de vérification')), 'le spot choisi n’est pas affiché');
    await go('/vendeur/gestion'); await at('/vendeur/mon-spot');
    await page.getByRole('button', { name: 'Mes spots (2)' }).click(); await at('/vendeur/spots');
    await page.getByRole('button', { name: new RegExp(spot.name) }).click(); await at('/vendeur/gestion');
    check((await sees(spot.name)) && (await page.getByRole('button', { name: /Changer de spot/ }).count()) === 1, 'retour au premier spot impossible');
    await shot('v-deux-spots');
    supabase.db.vendorSpots.pop();
    await alertes(spot.id);
    await go('/vendeur/mon-spot');
  }

  /** Alertes : activation depuis le profil, nouveauté annoncée au retour dans l'application, puis ouverture. */
  async function alertes(id) {
    const titles = () => page.evaluate(() => window.alertes.map((a) => a.title));
    const toggle = () => page.getByRole('switch', { name: 'Notifications', exact: true }).locator('visible=true');
    const comeBack = async () => { await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await pause(1500); };
    await go('/profil');
    check((await toggle().getAttribute('aria-checked')) === 'false' && (await titles()).length === 0, 'les alertes devraient être éteintes au départ');
    await shot('alertes-eteintes');
    await toggle().click(); await pause(2000);
    check((await toggle().getAttribute('aria-checked')) === 'true' && (await titles()).join() === 'Alertes activées', `activation incorrecte : ${await titles()}`);
    await shot('alertes-activees');
    supabase.db.reviews.push({ id: '00000000-0000-4000-8000-900000000099', spot_id: id, user_id: 'client-99', commune: 'Cocody', stars: 5, body: 'Super piment', updated_at: '2026-11-26T18:55:00Z' });
    await comeBack();
    await comeBack();
    check((await titles()).join() === 'Alertes activées,Nouvel avis 5 étoiles', `le nouvel avis devrait être annoncé une seule fois : ${await titles()}`);
    await page.evaluate(() => window.alertes.at(-1).onclick());
    await at('/vendeur/gestion/avis');
    check(await sees('Super piment'), 'l’alerte n’ouvre pas les avis');
    await go('/vendeur/gestion/notifications');
    check((await toggle().getAttribute('aria-checked')) === 'true', 'le réglage n’est pas gardé après rechargement');
    await shot('alertes-vendeur');
    await toggle().click(); await pause(1000);
    check((await toggle().getAttribute('aria-checked')) === 'false', 'impossible d’éteindre les alertes');
  }
}

/** Écrans 24 et 25, visibles dans l'aperçu réservé au développement. */
async function etats(context, label) {
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`[${label}] erreur JS (aperçu) : ${e.message}`));
  await page.goto(`${server.url}/etats`);
  const button = (name) => page.getByRole('button', { name, exact: true }).locator('visible=true');
  for (const [name, file, close] of [['24 · Chargement', '24-chargement', 'Fermer l’aperçu'], ['25 · Erreur', '25-erreur', 'Réessayer']]) {
    await button(name).click({ timeout: 20000 }); await page.waitForTimeout(900);
    await page.screenshot({ path: `${DIR}/${label}-${file}.png` });
    if ((await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) > 0) problems.push(`[${label}] ${file} : débordement horizontal`);
    await button(close).click(); await page.waitForTimeout(500);
  }
  await page.close();
}

// Captures de la maquette, pour la comparaison visuelle.
const mock = await serve('..');
const ref = await browser.newPage({ viewport: { width: 1800, height: 1100 } });
await ref.goto(`${mock.url}/PorcHub%20Clients.dc.html`);
await ref.locator('[data-screen-label="01 Splash"]').waitFor({ timeout: 20000 }).catch(() => {});
await ref.waitForTimeout(3000);
for (const [label, name] of [['01 Splash', '01'], ['02 Onboarding valeur', '02'], ['03 Onboarding localisation', '03'], ['04 Onboarding commune', '04'], ['05 Accueil carte', '05'], ['05b Légende', '05b'], ['06 Fiche bottom sheet', '06'], ['09 Liste', '09'], ['10 Filtres', '10'], ['11 Recherche', '11'], ['12 Résultats', '12'], ['07 Fiche plein écran', '07'], ['08 Fiche suite', '08'], ['13 Écrire un avis', '13'], ['14 Confirmation avis', '14'], ['15 Favoris', '15'], ['16 Connexion', '16'], ['18 Profil', '18'], ['19 Mes avis', '19'], ['21 Favoris vide', '21'], ['22 Hors connexion', '22'], ['23 Localisation refusée', '23'], ['24 Chargement', '24'], ['25 Erreur', '25']]) {
  const el = ref.locator(`[data-screen-label="${label}"]`);
  if (await el.count()) await el.screenshot({ path: `${DIR}/maquette-${name}.png` });
  else console.log('maquette indisponible :', label);
}

await ref.goto(`${mock.url}/PorcHub%20Vendeurs.dc.html`);
await ref.locator('[data-screen-label="01 Landing vendeur"]').waitFor({ timeout: 20000 }).catch(() => {});
await ref.waitForTimeout(3000);
for (const [label, name] of [['01 Landing vendeur', 'v01'], ['02 Inscription · Téléphone', 'v02'], ['04 Inscription · Infos du spot', 'v04'], ['05 Inscription · Horaires', 'v05'], ['06 Inscription · Type de service', 'v06'], ['07 Inscription · Fourchette de prix', 'v07'], ['08 Inscription · Position sur la carte', 'v08'], ['09 Vidéo · Guide pour bien filmer', 'v09'], ['11 Vidéo · Recadrage et compression', 'v11'], ['12 Vidéo · Aperçu avant publication', 'v12'], ['17 Ma fiche · Galerie de vidéos', 'v17'], ['31 Vidéo en validation', 'v31'], ['32 Vidéo refusée', 'v32'], ['13 Tableau de bord', 'v13'], ['14 Ma fiche · Accueil', 'v14'], ['15 Ma fiche · Horaires', 'v15'], ['16 Ma fiche · Menu et prix', 'v16'], ['18 Avis · Liste', 'v18'], ['19 Avis · Réponse publique', 'v19'], ['20 Avis · Signalement', 'v20'], ['33 Compte', 'v33'], ['34 Notifications', 'v34'], ['35 Aide et contact', 'v35'], ['36 Conditions et confidentialité en résumé', 'v36']]) {
  const el = ref.locator(`[data-screen-label="${label}"]`);
  if (await el.count()) await el.screenshot({ path: `${DIR}/maquette-${name}.png` });
  else console.log('maquette indisponible :', label);
}

for (const [file, screens] of [['PorcHub%20Admin.dc.html', ['01 Connexion admin', '02 Tableau de bord', '03 Restaurants · Liste', '04 Restaurant · Détail']], ['PorcHub%20Admin%202.dc.html', ['05 Contenus · Vidéos', '06 Contenus · Avis', '07 Contenus · Signalements', '08 Utilisateurs · Liste', '09 Utilisateur · Fiche', '11 Communes · Carte et densité', '12 Paramètres']], ['PorcHub%20Admin%203.dc.html', ['13 État · Chargement (squelettes)', '14 État · Aucun résultat', '15 État · Rien à modérer', '16 État · Erreur', '17 État · Confirmation avant suppression', '18 État · Sélection multiple', '19 État · Notification de succès']]]) {
  await ref.goto(`${mock.url}/${file}`);
  await ref.locator(`[data-screen-label="${screens[0]}"]`).waitFor({ timeout: 20000 }).catch(() => {});
  await ref.waitForTimeout(3000);
  for (const name of screens) {
    const el = ref.locator(`[data-screen-label="${name}"]`);
    if (await el.count()) await el.screenshot({ path: `${DIR}/maquette-a${name.slice(0, 2)}.png` });
    else console.log('maquette indisponible :', name);
  }
}

await browser.close();
server.close(); mock.close(); supabase.close();
console.log(problems.length ? `${problems.length} problème(s) :\n${[...new Set(problems)].join('\n')}` : 'Aucun problème détecté.');
process.exit(problems.length ? 1 : 0);
