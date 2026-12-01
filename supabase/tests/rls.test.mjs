/** Droits d'accès, vérifiés sur un vrai moteur PostgreSQL (PGlite) avec une imitation minimale de Supabase. */
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { SEED, seed } from '../../scripts/make-seed.mjs';

const A = '00000000-0000-0000-0000-00000000000a';
const B = '00000000-0000-0000-0000-00000000000b';
const OLD = '00000000-0000-0000-0000-0000000000ff';

async function database() {
  const db = new PGlite();
  // Comme Supabase par défaut : tout est accordé aux rôles publics, la migration doit le retirer.
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key, phone text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
    insert into auth.users (id) values ('${OLD}');
    -- Imitation du stockage : mêmes colonnes utiles et mêmes droits ouverts que Supabase, les règles font le tri.
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, version text default gen_random_uuid()::text, metadata jsonb);
    alter table storage.objects enable row level security;
    grant usage on schema storage to anon, authenticated;
    grant select, insert, update, delete on storage.objects to anon, authenticated;
  `);
  const dir = new URL('../migrations/', import.meta.url);
  const files = (await readdir(dir)).sort();
  const run = async () => { for (const f of files) await db.exec(await readFile(new URL(f, dir), 'utf8')); };
  await run();
  await run(); // relançable sans erreur
  await db.exec(`insert into auth.users (id, phone) values ('${A}', '2250700000001'), ('${B}', '2250700000002')`);
  const as = async (role, uid, sql) => {
    await db.exec(`reset role; select set_config('test.uid', '${uid ?? ''}', false); set role ${role};`);
    try { return await db.query(sql); } finally { await db.exec('reset role'); }
  };
  return { db, as };
}

const denied = (promise) => assert.rejects(promise, /permission denied/);

test('un profil non vérifié est créé avec chaque compte, y compris les anciens', async () => {
  const { db } = await database();
  const { rows } = await db.query('select id, display_name, phone_verified from public.profiles order by id');
  assert.deepEqual(rows.map((r) => r.id), [A, B, OLD]);
  assert.ok(rows.every((r) => r.phone_verified === false && r.display_name === ''));
});

test('un visiteur sans compte ne peut rien lire ni écrire', async () => {
  const { as } = await database();
  await denied(as('anon', null, 'select * from public.profiles'));
  await denied(as('anon', null, "update public.profiles set display_name = 'x'"));
  await denied(as('anon', null, 'select public.delete_my_account()'));
});

test('chacun ne voit et ne modifie que son profil', async () => {
  const { db, as } = await database();
  assert.deepEqual((await as('authenticated', A, 'select id from public.profiles')).rows, [{ id: A }]);
  await as('authenticated', A, `update public.profiles set display_name = 'Aya' where id = '${A}'`);
  const other = await as('authenticated', A, `update public.profiles set display_name = 'pirate' where id = '${B}'`);
  assert.equal(other.affectedRows, 0);
  const { rows } = await db.query(`select display_name from public.profiles where id in ('${A}', '${B}') order by id`);
  assert.deepEqual(rows.map((r) => r.display_name), ['Aya', '']);
});

test('impossible de se déclarer vérifié, de changer d’identité, d’ajouter ou d’effacer un profil', async () => {
  const { as } = await database();
  await denied(as('authenticated', A, 'update public.profiles set phone_verified = true'));
  await denied(as('authenticated', A, `update public.profiles set id = '${B}'`));
  await denied(as('authenticated', A, `insert into public.profiles (id) values ('${A}')`));
  await denied(as('authenticated', A, 'delete from public.profiles'));
  await denied(as('authenticated', A, 'truncate public.profiles'));
});

test('un prénom trop long est refusé', async () => {
  const { as } = await database();
  await assert.rejects(as('authenticated', A, `update public.profiles set display_name = repeat('a', 31)`), /check constraint/);
});

test('la suppression efface seulement le compte de la personne connectée', async () => {
  const { db, as } = await database();
  await assert.rejects(as('authenticated', null, 'select public.delete_my_account()'), /Connexion requise/);
  await as('authenticated', A, 'select public.delete_my_account()');
  for (const table of ['auth.users', 'public.profiles'])
    assert.deepEqual((await db.query(`select id from ${table} order by id`)).rows.map((r) => r.id), [B, OLD]);
});

/* ---------- Étape 2 : spots, avis, blocages, signalements, favoris ---------- */
const AWA = 'tantie-awa';
const publish = (stars, body = '') => `insert into public.reviews (spot_id, stars, body) values ('${AWA}', ${stars}, '${body}')`;
const spots = async (as, role = 'anon', uid = null) => (await as(role, uid, 'select * from public.list_spots()')).rows;
const others = async (as, role, uid) => (await as(role, uid, `select * from public.spot_reviews('${AWA}')`)).rows;

test('le script des spots d’essai correspond aux données de l’application', async () => {
  assert.equal(await readFile(SEED, 'utf8'), seed(), 'lancer : node scripts/make-seed.mjs');
});

test('spots : lisibles par tous via list_spots, jamais modifiables', async () => {
  const { db, as } = await database();
  const list = await spots(as);
  assert.equal(list.length, 13);
  const awa = list.find((s) => s.id === AWA);
  assert.deepEqual([Number(awa.rating), Number(awa.reviews), awa.menu.length, awa.phone, awa.is_test], [4.8, 214, 6, null, true]);
  for (const role of ['anon', 'authenticated']) {
    await denied(as(role, A, 'select * from public.spots'));
    await denied(as(role, A, "update public.spots set name = 'pirate'"));
    await denied(as(role, A, 'delete from public.spots'));
  }
  await db.exec(`update public.spots set published = false where id = '${AWA}'`);
  assert.equal((await spots(as)).length, 12);
});

test('un vrai spot : la note vient uniquement des avis publiés', async () => {
  const { db, as } = await database();
  await db.exec(`update public.spots set base_rating = 0, base_reviews = 0 where id = '${AWA}'`);
  let awa = (await spots(as)).find((s) => s.id === AWA);
  assert.deepEqual([Number(awa.rating), Number(awa.reviews)], [0, 0]);
  await as('authenticated', A, publish(5));
  await as('authenticated', B, publish(2));
  awa = (await spots(as)).find((s) => s.id === AWA);
  assert.deepEqual([Number(awa.rating), Number(awa.reviews)], [3.5, 2]);
  await db.exec(`update public.reviews set status = 'hidden' where user_id = '${B}'`);
  awa = (await spots(as)).find((s) => s.id === AWA);
  assert.deepEqual([Number(awa.rating), Number(awa.reviews)], [5, 1]);
});

test('avis : en son nom seulement, un par spot, notes bornées', async () => {
  const { as } = await database();
  await denied(as('anon', null, publish(5)));
  await denied(as('authenticated', A, `insert into public.reviews (spot_id, stars, user_id) values ('${AWA}', 5, '${B}')`));
  await denied(as('authenticated', A, `insert into public.reviews (spot_id, stars, status) values ('${AWA}', 5, 'published')`));
  for (const bad of [publish(0), publish(6), publish(5, 'x'.repeat(501))]) await assert.rejects(as('authenticated', A, bad), /check constraint/);
  await as('authenticated', A, publish(4, 'bon'));
  await assert.rejects(as('authenticated', A, publish(1)), /duplicate key/);
  const hack = await as('authenticated', B, "update public.reviews set body = 'pirate'");
  assert.equal(hack.affectedRows, 0);
  assert.equal((await as('authenticated', B, 'delete from public.reviews')).affectedRows, 0);
  assert.equal((await as('authenticated', B, 'select * from public.reviews')).rows.length, 0);
  await denied(as('anon', null, 'select * from public.reviews'));
});

test('avis publics : prénom sans numéro, sans le sien ; un prénom vide devient « Utilisateur »', async () => {
  const { as } = await database();
  await as('authenticated', A, publish(4, 'bon'));
  let [row] = await others(as, 'anon', null);
  assert.deepEqual(Object.keys(row).sort(), ['author', 'author_id', 'body', 'commune', 'id', 'stars', 'updated_at']);
  assert.equal(row.author, 'Utilisateur');
  await as('authenticated', A, "update public.profiles set display_name = 'Aya'");
  [row] = await others(as, 'authenticated', B);
  assert.equal(row.author, 'Aya');
  assert.equal((await others(as, 'authenticated', A)).length, 0);
});

test('modération : un avis masqué disparaît et son auteur ne peut ni le réafficher ni le remplacer', async () => {
  const { db, as } = await database();
  await as('authenticated', A, publish(1, 'insulte'));
  await db.exec("update public.reviews set status = 'hidden'");
  assert.equal((await others(as, 'anon', null)).length, 0);
  await denied(as('authenticated', A, "update public.reviews set status = 'published'"));
  assert.equal((await as('authenticated', A, 'delete from public.reviews')).affectedRows, 0);
  await assert.rejects(as('authenticated', A, publish(5)), /duplicate key/);
});

test('blocage : masque les avis pour soi seulement, et reste privé', async () => {
  const { as } = await database();
  await as('authenticated', A, publish(4));
  await as('authenticated', B, `insert into public.blocks (blocked_id, name) values ('${A}', 'Aya')`);
  assert.equal((await others(as, 'authenticated', B)).length, 0);
  assert.equal((await others(as, 'anon', null)).length, 1);
  assert.equal((await others(as, 'authenticated', OLD)).length, 1);
  assert.equal((await as('authenticated', A, 'select * from public.blocks')).rows.length, 0);
  await assert.rejects(as('authenticated', B, `insert into public.blocks (blocked_id) values ('${B}')`), /check constraint/);
  await denied(as('authenticated', A, `insert into public.blocks (user_id, blocked_id) values ('${B}', '${OLD}')`));
  await as('authenticated', B, 'delete from public.blocks');
  assert.equal((await others(as, 'authenticated', B)).length, 1);
});

test('signalements : envoi seulement, motifs prévus, copie du texte, envois en masse freinés', async () => {
  const { db, as } = await database();
  await as('authenticated', A, publish(1, 'texte signalé'));
  const { id } = (await db.query('select id from public.reviews')).rows[0];
  const send = (reason, review = 'null') => `insert into public.reports (spot_id, review_id, reason) values ('${AWA}', ${review}, '${reason}')`;
  await as('anon', null, send('Adresse fausse'));
  await as('authenticated', B, send('Faux avis', `'${id}'`));
  const { rows } = await db.query('select reporter_id, review_text from public.reports order by id');
  assert.deepEqual(rows, [{ reporter_id: null, review_text: null }, { reporter_id: B, review_text: 'texte signalé' }]);
  await assert.rejects(as('anon', null, send('n’importe quoi')), /check constraint/);
  for (const role of ['anon', 'authenticated']) await denied(as(role, B, 'select * from public.reports'));
  await denied(as('authenticated', B, `insert into public.reports (spot_id, reason, reporter_id) values ('${AWA}', 'Faux avis', '${A}')`));
  for (let i = 0; i < 19; i++) await as('authenticated', B, send('Autre problème'));
  await assert.rejects(as('authenticated', B, send('Autre problème')), /Trop de signalements/);
});

test('favoris : chacun les siens, taille limitée', async () => {
  const { as } = await database();
  const lists = `'[{"id":"a-tester","name":"À tester","spotIds":["tantie-awa"]}]'`;
  await as('authenticated', A, `insert into public.libraries (lists) values (${lists})`);
  assert.equal((await as('authenticated', B, 'select * from public.libraries')).rows.length, 0);
  assert.equal((await as('authenticated', B, "update public.libraries set lists = '[]'")).affectedRows, 0);
  assert.equal((await as('authenticated', A, "update public.libraries set lists = '[]'")).affectedRows, 1);
  await denied(as('anon', null, 'select * from public.libraries'));
  await denied(as('authenticated', B, `insert into public.libraries (user_id, lists) values ('${OLD}', '[]')`));
  await assert.rejects(as('authenticated', B, `insert into public.libraries (lists) values (jsonb_build_array(repeat(md5(random()::text), 2000)))`), /check constraint/);
});

test('suppression du compte : avis, favoris et blocages partent avec lui', async () => {
  const { db, as } = await database();
  await as('authenticated', A, publish(4));
  await as('authenticated', A, "insert into public.libraries (lists) values ('[]')");
  await as('authenticated', A, `insert into public.blocks (blocked_id) values ('${B}')`);
  await as('authenticated', B, `insert into public.blocks (blocked_id) values ('${A}')`);
  await db.exec("update public.reviews set status = 'hidden'");
  await as('authenticated', A, 'select public.delete_my_account()');
  for (const table of ['reviews', 'libraries', 'blocks'])
    assert.equal((await db.query(`select * from public.${table}`)).rows.length, 0, table);
});

/* ---------- Étape 3 : vendeurs ---------- */
const DAY = { open: 11, close: 23 };
const spotDraft = (patch = {}) => ({
  name: 'Chez Test', type: 'maquis', commune: 'Cocody', address: 'Rue des tests', landmark: 'face à la pharmacie', phone: '',
  hours: [null, DAY, DAY, DAY, DAY, { open: 11, close: 25 }, DAY], dine_in: true, takeaway: false, delivery: false,
  price_min: 1500, price_max: 6000, dish_name: 'Porc braisé', dish_price: 3500, latitude: 5.36, longitude: -3.98, ...patch,
});
const submit = (patch) => `select public.submit_spot('${JSON.stringify(spotDraft(patch)).replaceAll("'", "''")}'::jsonb) as id`;
const mySpot = async (as, uid) => (await as('authenticated', uid, 'select * from public.my_spot()')).rows;

test('vendeur : compte obligatoire, spot invisible tant qu’il n’est pas approuvé', async () => {
  const { db, as } = await database();
  await denied(as('anon', null, submit()));
  await denied(as('anon', null, 'select * from public.my_spot()'));
  await assert.rejects(as('authenticated', null, submit()), /Connexion requise/);
  const { id } = (await as('authenticated', A, submit())).rows[0];
  assert.match(id, /^v-[0-9a-f]{32}$/);
  assert.equal((await spots(as)).length, 13);
  const [mine] = await mySpot(as, A);
  assert.deepEqual([mine.id, mine.published, mine.refusal, mine.phone, mine.price_max], [id, false, '', null, 6000]);
  assert.equal((await mySpot(as, B)).length, 0);
  await denied(as('authenticated', A, 'update public.spots set published = true'));
  const stored = (await db.query(`select base_rating, base_reviews, top_rated, is_test, owner_id from public.spots where id = '${id}'`)).rows[0];
  assert.deepEqual([Number(stored.base_rating), stored.base_reviews, stored.top_rated, stored.is_test, stored.owner_id], [0, 0, false, false, A]);
});

test('vendeur : les champs réservés envoyés en plus sont ignorés', async () => {
  const { as } = await database();
  await as('authenticated', A, submit({ published: true, top_rated: true, base_rating: 5, base_reviews: 999, owner_id: B, id: 'tantie-awa', is_test: true }));
  const [mine] = await mySpot(as, A);
  assert.equal(mine.published, false);
  assert.notEqual(mine.id, 'tantie-awa');
  assert.equal((await mySpot(as, B)).length, 0);
});

test('vendeur : chaque information est revérifiée par le serveur', async () => {
  const { as } = await database();
  const bad = {
    name: [{ name: 'a' }, { name: ' ' }, { name: 'x'.repeat(61) }],
    type: [{ type: 'braise' }, { type: '' }],
    commune: [{ commune: 'Paris' }],
    address: [{ address: 'ab' }, { address: 'x'.repeat(121) }],
    landmark: [{ landmark: 'x'.repeat(121) }],
    phone: [{ phone: '0700000000' }, { phone: '+22507' }, { phone: 'javascript:alert(1)' }],
    hours: [{ hours: null }, { hours: 'x' }, { hours: [DAY] }, { hours: Array(7).fill(null) }, { hours: Array(7).fill({ open: 11, close: 11 }) },
      { hours: Array(7).fill({ open: 24, close: 25 }) }, { hours: Array(7).fill({ open: 1, close: 26 }) }, { hours: Array(7).fill({ open: '1', close: 2 }) },
      { hours: Array(7).fill({ open: 1.5, close: 3 }) }, { hours: Array(7).fill([]) }],
    service: [{ dine_in: false }, { dine_in: 'true' }],
    price: [{ price_min: 0 }, { price_min: 7000 }, { price_max: 300000 }, { price_min: -5 }, { price_min: 1.5 }, { price_max: '' }],
    dish: [{ dish_price: 0 }, { dish_price: null }, { dish_name: 'x'.repeat(41) }],
    position: [{ latitude: 48.85, longitude: 2.35 }, { latitude: '5.36' }, { longitude: null }],
  };
  for (const [field, cases] of Object.entries(bad))
    for (const patch of cases) await assert.rejects(as('authenticated', A, submit(patch)), new RegExp(`SPOT_INVALIDE ${field}`), JSON.stringify(patch));
  assert.equal((await mySpot(as, A)).length, 0);
  await as('authenticated', A, submit({ dish_name: '', dish_price: null, phone: '+2250700000001', hours: Array(7).fill({ open: 0, close: 24 }) }));
  assert.deepEqual((await mySpot(as, A))[0].dishes, []);
});

test('vendeur : un seul spot, modifiable avant validation, figé ensuite ; le refus s’efface au renvoi', async () => {
  const { db, as } = await database();
  const { id } = (await as('authenticated', A, submit())).rows[0];
  await db.exec(`update public.spots set refusal = 'Adresse introuvable' where id = '${id}'`);
  assert.equal((await mySpot(as, A))[0].refusal, 'Adresse introuvable');
  assert.equal((await as('authenticated', A, submit({ name: 'Nouveau nom' }))).rows[0].id, id);
  assert.deepEqual((await mySpot(as, A)).map((s) => [s.name, s.refusal]), [['Nouveau nom', '']]);
  await db.exec(`update public.spots set published = true where id = '${id}'`);
  await assert.rejects(as('authenticated', A, submit({ name: 'Autre chose' })), /Spot déjà en ligne/);
  const live = (await spots(as)).find((s) => s.id === id);
  assert.deepEqual([live.name, live.address, Number(live.rating), Number(live.reviews), live.is_test], ['Nouveau nom', 'Rue des tests · face à la pharmacie', 0, 0, false]);
});

test('vendeur : pas d’avis sur son propre spot ; le spot part avec le compte', async () => {
  const { db, as } = await database();
  const { id } = (await as('authenticated', A, submit())).rows[0];
  await db.exec(`update public.spots set published = true where id = '${id}'`);
  const review = `insert into public.reviews (spot_id, stars) values ('${id}', 5)`;
  await assert.rejects(as('authenticated', A, review), /Pas d’avis sur son propre spot/);
  await as('authenticated', B, review);
  await as('authenticated', A, publish(4));
  await as('authenticated', A, 'select public.delete_my_account()');
  assert.equal((await db.query(`select * from public.spots where id = '${id}'`)).rows.length, 0);
  assert.equal((await spots(as)).length, 13);
});

/* ---------- Étape 4 : gestion et statistiques ---------- */
const json = (x) => `'${JSON.stringify(x).replaceAll("'", "''")}'::jsonb`;
/** A tient un spot en ligne, B y a laissé un avis. */
async function live() {
  const { db, as } = await database();
  const { id } = (await as('authenticated', A, submit())).rows[0];
  await db.exec(`update public.spots set published = true where id = '${id}'`);
  await as('authenticated', B, `insert into public.reviews (spot_id, stars, body) values ('${id}', 4, 'Bon')`);
  const space = async (uid = A) => (await as('authenticated', uid, 'select public.vendor_space() as v')).rows[0].v;
  return { db, as, id, space };
}

test('gestion : réservée au propriétaire d’un spot en ligne', async () => {
  const { db, as, id, space } = await live();
  await denied(as('anon', null, 'select public.vendor_space()'));
  assert.equal(await space(B), null);
  const calls = [
    `select public.vendor_save_hours(${json(Array(7).fill(DAY))})`,
    'select public.vendor_close(null)',
    `select public.vendor_save_menu('[]'::jsonb, 0, 500, 900)`,
    `select public.vendor_save_phone('')`,
    `select public.vendor_request_identity(${json({ name: 'Pirate', commune: 'Cocody', address: 'ailleurs' })})`,
    `select public.vendor_reply('${B}', 'pirate')`,
  ];
  for (const sql of calls) {
    await denied(as('anon', null, sql));
    await assert.rejects(as('authenticated', B, sql), /Spot pas encore en ligne/, sql);
  }
  await db.exec(`update public.spots set published = false where id = '${id}'`);
  for (const sql of calls) await assert.rejects(as('authenticated', A, sql), /Spot pas encore en ligne/, sql);
  for (const sql of ['select * from public.spot_stats', `insert into public.spot_stats (spot_id, day, kind, n) values ('${id}', now(), 'view', 999)`, `select public.approve_identity('${id}')`, 'select public.vendor_spot_id()'])
    await denied(as('authenticated', A, sql));
});

test('gestion : horaires, fermeture, téléphone et menu s’appliquent tout de suite, après vérification', async () => {
  const { as, id, space } = await live();
  const run = (sql) => as('authenticated', A, sql);
  await run(`select public.vendor_save_hours(${json(Array(7).fill({ open: 9, close: 18 }))})`);
  for (const bad of [null, Array(7).fill(null), [DAY], Array(7).fill({ open: 5, close: 40 })])
    await assert.rejects(run(`select public.vendor_save_hours(${bad === null ? 'null' : json(bad)})`), /SPOT_INVALIDE hours/);
  await run(`select public.vendor_save_phone('+2250700000009')`);
  await assert.rejects(run(`select public.vendor_save_phone('12')`), /SPOT_INVALIDE phone/);

  const menu = [{ name: 'Alloco', price: 1000 }, { name: 'Kédjenou', price: 4000 }, { name: 'Côtes', price: 3000 }, { name: 'Attiéké', price: 500 }];
  await run(`select public.vendor_save_menu(${json(menu)}, 2, 500, 4000)`);
  for (const [m, star, min, max, what] of [
    [[{ name: 'x', price: 500 }], 0, 500, 900, 'menu'], [[{ name: 'Plat', price: 5 }], 0, 500, 900, 'menu'], [[{ name: 'Plat', price: '1e3' }], 0, 500, 900, 'menu'],
    [Array(31).fill({ name: 'Plat', price: 500 }), 0, 500, 900, 'menu'], [menu, 4, 500, 900, 'menu'], [menu, -1, 500, 900, 'menu'], [menu, 0, 900, 500, 'price'],
  ]) await assert.rejects(run(`select public.vendor_save_menu(${json(m)}, ${star}, ${min}, ${max})`), new RegExp(`SPOT_INVALIDE ${what}`));
  let shown = (await spots(as)).find((s) => s.id === id);
  assert.deepEqual([shown.hours[0], shown.phone, shown.price_min, shown.price_max, shown.menu.length], [{ open: 9, close: 18 }, '+2250700000009', 500, 4000, 4]);
  assert.deepEqual(shown.dishes.map((d) => d.name), ['Côtes', 'Alloco', 'Kédjenou']);
  await run(`select public.vendor_save_menu('[]'::jsonb, 0, 500, 900)`);
  shown = (await spots(as)).find((s) => s.id === id);
  assert.deepEqual([shown.menu, shown.dishes], [null, []]);

  const closures = async () => (await as('anon', null, 'select spot_id from public.spot_closures()')).rows.map((r) => r.spot_id);
  const today = `(now() at time zone 'utc')::date`;
  await run(`select public.vendor_close(${today})`);
  assert.deepEqual(await closures(), [id]);
  for (const bad of [`${today} - 1`, `${today} + 91`]) await assert.rejects(run(`select public.vendor_close(${bad})`), /SPOT_INVALIDE closed/);
  await run('select public.vendor_close(null)');
  assert.deepEqual(await closures(), []);
  assert.equal((await space()).spot.closed_until, null);
});

test('identité : l’ancienne reste visible jusqu’à l’approbation', async () => {
  const { db, as, id, space } = await live();
  const ask = (patch) => as('authenticated', A, `select public.vendor_request_identity(${json({ name: 'Chez Test', commune: 'Cocody', address: 'Rue des tests', landmark: 'face à la pharmacie', ...patch })})`);
  await ask({ name: 'Nouveau nom', commune: 'Marcory' });
  assert.equal((await spots(as)).find((s) => s.id === id).name, 'Chez Test');
  assert.equal((await space()).spot.pending_identity.name, 'Nouveau nom');
  await assert.rejects(ask({ commune: 'Paris' }), /SPOT_INVALIDE commune/);
  await ask({});
  assert.equal((await space()).spot.pending_identity, null, 'revenir à l’existant annule la demande');
  await ask({ name: 'Nouveau nom' });
  await db.exec(`select public.approve_identity('${id}')`);
  assert.deepEqual([(await spots(as)).find((s) => s.id === id).name, (await space()).spot.pending_identity], ['Nouveau nom', null]);
});

test('réponses aux avis : sur son spot seulement, visibles de tous, hors de portée de l’auteur de l’avis', async () => {
  const { db, as, id, space } = await live();
  const [review] = (await space()).reviews;
  assert.deepEqual([review.stars, review.body, review.reply, review.author], [4, 'Bon', '', 'Utilisateur']);
  assert.ok(!JSON.stringify(await space()).includes('2250700000002'), 'jamais le numéro du client');
  await as('authenticated', A, `select public.vendor_reply('${review.id}', '  Merci !  ')`);
  const seen = async (role, uid) => (await as(role, uid, `select reply, mine from public.spot_replies('${id}')`)).rows;
  assert.deepEqual(await seen('anon', null), [{ reply: 'Merci !', mine: false }]);
  assert.deepEqual(await seen('authenticated', B), [{ reply: 'Merci !', mine: true }]);
  await denied(as('authenticated', B, `update public.reviews set reply = 'faux' where id = '${review.id}'`));
  await assert.rejects(as('authenticated', A, `select public.vendor_reply('${review.id}', repeat('a', 501))`), /SPOT_INVALIDE reply/);

  // Un avis sur un autre spot.
  await as('authenticated', B, `insert into public.reviews (spot_id, stars) values ('tantie-awa', 1)`);
  const elsewhere = (await db.query(`select id from public.reviews where spot_id = 'tantie-awa' limit 1`)).rows[0].id;
  await assert.rejects(as('authenticated', A, `select public.vendor_reply('${elsewhere}', 'x')`), /Avis introuvable/);

  await as('authenticated', A, `select public.vendor_reply('${review.id}', '')`);
  assert.deepEqual(await seen('anon', null), []);
  await db.exec(`update public.reviews set status = 'hidden' where id = '${review.id}'`);
  assert.equal((await space()).reviews.length, 0);
  await assert.rejects(as('authenticated', A, `select public.vendor_reply('${review.id}', 'x')`), /Avis introuvable/);
  await as('authenticated', A, `insert into public.reports (spot_id, reason) values ('${id}', 'Informations fausses sur mon spot')`);
});

test('statistiques : comptées pour les vrais spots en ligne, sauf par leur propriétaire', async () => {
  const { db, as, id, space } = await live();
  const hit = (role, uid, spot, kind) => as(role, uid, `select public.record_event('${spot}', '${kind}')`);
  await hit('anon', null, id, 'view');
  await hit('authenticated', B, id, 'view');
  await hit('authenticated', B, id, 'call');
  await hit('authenticated', A, id, 'view');
  await hit('anon', null, id, 'piratage');
  await hit('anon', null, 'tantie-awa', 'view');
  await hit('anon', null, 'inconnu', 'view');
  assert.deepEqual((await space()).stats.map((s) => `${s.kind}:${s.n}`).sort(), ['call:1', 'view:2']);
  assert.equal((await db.query('select * from public.spot_stats')).rows.length, 2);
  await as('authenticated', A, 'select public.delete_my_account()');
  assert.equal((await db.query('select * from public.spot_stats')).rows.length, 0);
});

/* ---------- Étape 5 : vidéos ---------- */
const file = (uid, name = 'v1.mp4') => `${uid}/${name}`;
const upload = (as, uid, path, role = 'authenticated') => as(role, uid, `insert into storage.objects (bucket_id, name) values ('videos', '${path}')`);
const readable = async (as, role, uid) => (await as(role, uid, 'select name from storage.objects order by name')).rows.map((r) => r.name);
const add = (as, uid, path, duration = 18) => as('authenticated', uid, `select public.vendor_add_video('${path}', 'Porc du jour', ${duration}) as id`);
const refusedByRules = (promise) => assert.rejects(promise, /row-level security|permission denied/);

test('vidéos : dossier privé et limité', async () => {
  const { db } = await database();
  assert.deepEqual((await db.query('select public, file_size_limit::int as size, allowed_mime_types as types from storage.buckets')).rows, [{ public: false, size: 20971520, types: ['video/mp4', 'video/quicktime'] }]);
});

test('vidéos : envoi réservé aux vendeurs, chacun dans son dossier, nombre limité', async () => {
  const { as } = await live();
  await refusedByRules(upload(as, null, file(A), 'anon'));
  await refusedByRules(upload(as, B, file(B)));
  await refusedByRules(upload(as, B, file(A)));
  await refusedByRules(upload(as, A, file(B)));
  for (const bad of ['x.mp4', `${A}/../x.mp4`, `${A}/sous/x.mp4`, `${A}/x.exe`]) await refusedByRules(upload(as, A, bad));
  for (let i = 0; i < 10; i++) await upload(as, A, file(A, `v${i}.mp4`));
  await refusedByRules(upload(as, A, file(A, 'v10.mp4')));
  await denied(as('anon', null, 'select * from public.spot_videos'));
  await denied(as('authenticated', A, "update public.spot_videos set status = 'approved'"));
});

test('vidéos : invisibles tant qu’elles ne sont pas approuvées', async () => {
  const { db, as, id } = await live();
  await upload(as, A, file(A));
  await assert.rejects(add(as, A, file(A, 'absente.mp4')), /VIDEO_INVALIDE file/);
  await assert.rejects(add(as, B, file(A)), /Aucun spot/);
  await assert.rejects(add(as, A, file(A), 45), /VIDEO_INVALIDE duration/);
  await assert.rejects(as('authenticated', A, `select public.vendor_add_video('${file(A)}', repeat('a', 101), 10)`), /VIDEO_INVALIDE caption/);
  await denied(as('anon', null, `select public.vendor_add_video('${file(A)}', '', 10)`));
  const video = (await add(as, A, file(A))).rows[0].id;
  const media = async () => (await as('anon', null, `select path from public.spot_media('${id}')`)).rows.map((r) => r.path);
  assert.deepEqual([await media(), await readable(as, 'anon', null), await readable(as, 'authenticated', B)], [[], [], []]);
  assert.deepEqual(await readable(as, 'authenticated', A), [file(A)]);
  assert.deepEqual((await as('authenticated', A, 'select status from public.vendor_videos()')).rows, [{ status: 'pending' }]);
  assert.equal((await as('authenticated', B, 'select * from public.vendor_videos()')).rows.length, 0);

  await db.exec(`update public.spot_videos set status = 'approved' where id = '${video}'`);
  assert.deepEqual([await media(), await readable(as, 'anon', null)], [[file(A)], [file(A)]]);
  assert.ok((await as('authenticated', A, 'select reviewed_at from public.vendor_videos()')).rows[0].reviewed_at);
  await db.exec(`update public.spots set published = false where id = '${id}'`);
  assert.deepEqual([await media(), await readable(as, 'anon', null)], [[], []]);
});

test('vidéos : six au plus, ordre et suppression réservés au propriétaire', async () => {
  const { as, id, db } = await live();
  const ids = [];
  for (let i = 0; i < 7; i++) {
    await upload(as, A, file(A, `v${i}.mp4`));
    if (i < 6) ids.push((await add(as, A, file(A, `v${i}.mp4`))).rows[0].id);
  }
  await assert.rejects(add(as, A, file(A, 'v6.mp4')), /Trop de vidéos/);
  await db.exec(`update public.spot_videos set status = 'approved'`);
  const order = async () => (await as('anon', null, `select path from public.spot_media('${id}')`)).rows.map((r) => r.path.split('/')[1]);
  await as('authenticated', B, `select public.vendor_order_videos(array['${ids[2]}']::uuid[])`);
  assert.equal((await order())[0], 'v0.mp4');
  await as('authenticated', A, `select public.vendor_order_videos(array['${[ids[2], ids[0], ids[1], ...ids.slice(3)].join("','")}']::uuid[])`);
  assert.deepEqual((await order()).slice(0, 3), ['v2.mp4', 'v0.mp4', 'v1.mp4']);
  await assert.rejects(as('authenticated', B, `select public.vendor_delete_video('${ids[0]}')`), /Vidéo introuvable/);
  assert.equal((await as('authenticated', B, "delete from storage.objects")).affectedRows, 0);
  assert.equal((await as('authenticated', A, `select public.vendor_delete_video('${ids[0]}') as path`)).rows[0].path, file(A, 'v0.mp4'));
  assert.equal((await as('authenticated', A, `delete from storage.objects where name = '${file(A, 'v0.mp4')}'`)).affectedRows, 1);
  await as('authenticated', A, 'select public.delete_my_account()');
  assert.equal((await db.query('select * from public.spot_videos')).rows.length, 0);
});

test('vidéos : un fichier remplacé après son enregistrement n’est jamais montré', async () => {
  const { db, as, id } = await live();
  await upload(as, A, file(A));
  const video = (await add(as, A, file(A))).rows[0].id;
  await db.exec(`update public.spot_videos set status = 'approved' where id = '${video}'`);
  const media = async () => (await as('anon', null, `select path from public.spot_media('${id}')`)).rows.map((r) => r.path);
  assert.deepEqual(await media(), [file(A)]);

  // Effacer puis renvoyer sous le même nom : refusé.
  await as('authenticated', A, `delete from storage.objects where name = '${file(A)}'`);
  await refusedByRules(upload(as, A, file(A)));
  assert.deepEqual(await media(), []);

  // Un envoi qui contournerait les règles (adresse d'envoi préparée à l'avance) : le nouveau fichier reste caché.
  await db.exec(`insert into storage.objects (bucket_id, name) values ('videos', '${file(A)}')`);
  assert.deepEqual([await media(), await readable(as, 'anon', null), await readable(as, 'authenticated', B)], [[], [], []]);

  // Même ligne réécrite sur place (nouvelle version ou nouveau contenu) : cachée aussi.
  await upload(as, A, file(A, 'v2.mp4'));
  const second = (await add(as, A, file(A, 'v2.mp4'))).rows[0].id;
  await db.exec(`update public.spot_videos set status = 'approved' where id = '${second}'`);
  assert.deepEqual(await media(), [file(A, 'v2.mp4')]);
  for (const change of ["version = 'autre'", `metadata = '{"eTag":"autre"}'`]) {
    await db.exec('begin');
    await db.exec(`update storage.objects set ${change} where name = '${file(A, 'v2.mp4')}'`);
    assert.deepEqual((await db.query(`select path from public.spot_media('${id}')`)).rows, []);
    await db.exec('rollback');
  }
  assert.deepEqual(await media(), [file(A, 'v2.mp4')]);
});

test('réglage d’essai : publication automatique des vidéos, puis retour à la vérification', async () => {
  const { db, as, id } = await live();
  const script = async (name) => db.exec(await readFile(new URL(`../essais/${name}.sql`, import.meta.url), 'utf8'));
  const media = async () => (await as('anon', null, `select path from public.spot_media('${id}')`)).rows.map((r) => r.path.split('/')[1]);
  const states = async () => (await db.query('select status from public.spot_videos order by position')).rows.map((r) => r.status);
  const send = async (name) => { await upload(as, A, file(A, name)); await add(as, A, file(A, name)); };

  await send('avant.mp4');
  await send('refusee.mp4');
  await db.exec(`update public.spot_videos set status = 'refused' where path like '%refusee.mp4'`);
  await script('videos-auto-activer');
  await script('videos-auto-activer');
  await send('apres.mp4');
  assert.deepEqual(await states(), ['approved', 'refused', 'approved']);
  assert.deepEqual(await media(), ['avant.mp4', 'apres.mp4']);
  assert.ok((await db.query(`select reviewed_at from public.spot_videos where path like '%apres.mp4'`)).rows[0].reviewed_at);

  // La protection du fichier et la règle « spot en ligne » restent actives.
  await as('authenticated', A, `delete from storage.objects where name = '${file(A, 'apres.mp4')}'`);
  await refusedByRules(upload(as, A, file(A, 'apres.mp4')));
  assert.deepEqual(await media(), ['avant.mp4']);
  await db.exec(`update public.spots set published = false where id = '${id}'`);
  assert.deepEqual(await media(), []);
  await db.exec(`update public.spots set published = true where id = '${id}'`);

  await script('videos-auto-desactiver');
  await script('videos-auto-desactiver');
  await send('ensuite.mp4');
  assert.deepEqual(await states(), ['pending', 'refused', 'pending', 'pending']);
  assert.deepEqual(await media(), []);
});
