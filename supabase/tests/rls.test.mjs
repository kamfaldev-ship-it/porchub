/** Droits d'accès, vérifiés sur un vrai moteur PostgreSQL (PGlite) avec une imitation minimale de Supabase. */
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { MENUS } from '../../src/data/menus.ts';
import { SPOTS } from '../../src/data/spots.ts';

const A = '00000000-0000-0000-0000-00000000000a';
const B = '00000000-0000-0000-0000-00000000000b';
const OLD = '00000000-0000-0000-0000-0000000000ff';

async function database() {
  const db = new PGlite();
  // Comme Supabase par défaut : tout est accordé aux rôles publics, la migration doit le retirer.
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key, phone text, email text, created_at timestamptz not null default now(), last_sign_in_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('test.jwt', true), ''), '{}')::jsonb $$;
    grant usage on schema auth, public to anon, authenticated;
    grant execute on function auth.uid(), auth.jwt() to anon, authenticated;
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

test('après les scripts, les spots d’essai correspondent aux données de l’application', async () => {
  const { db } = await database();
  const { rows } = await db.query('select id, name, type, commune, base_rating, base_reviews, price_min, price_max, dishes, menu, hours, delivery, takeaway, equipments, top_rated from public.spots where is_test order by id');
  const want = [...SPOTS].sort((a, b) => (a.id < b.id ? -1 : 1)).map((s) => ({
    id: s.id, name: s.name, type: s.type, commune: s.commune, base_rating: s.rating, base_reviews: s.reviews, price_min: s.priceMin, price_max: s.priceMax,
    dishes: s.dishes, menu: MENUS[s.id] ?? null, hours: s.hours, delivery: s.delivery, takeaway: s.takeaway, equipments: s.equipments, top_rated: s.topRated,
  }));
  assert.deepEqual(rows.map((r) => ({ ...r, base_rating: Number(r.base_rating) })), want);
});

test('catégories : maquis et vendeur de rue refusés, les 5 nouvelles acceptées', async () => {
  const { db } = await database();
  await assert.rejects(db.exec("update public.spots set type = 'maquis' where id = 'tantie-awa'"), /spots_type_check/);
  await assert.rejects(db.exec("update public.spots set type = 'rue' where id = 'tantie-awa'"), /spots_type_check/);
  for (const t of ['four', 'grill', 'lounge', 'boucher', 'traiteur']) await db.exec(`update public.spots set type = '${t}' where id = 'tantie-awa'`);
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
  name: 'Chez Test', type: 'lounge', commune: 'Cocody', address: 'Rue des tests', landmark: 'face à la pharmacie', phone: '',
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
    type: [{ type: 'braise' }, { type: 'maquis' }, { type: 'rue' }, { type: '' }],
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

test('vendeur : le menu complet part avec le spot dès l’inscription ; sans menu envoyé, il ne change pas', async () => {
  const { db, as } = await database();
  const menu = [{ name: 'Porc braisé', price: 3500 }, { name: 'Alloco', price: 500, kind: 'accompagnement', note: '  ' }, { name: 'Bissap', price: 300, kind: 'boisson', note: '33 cl' }];
  const stored = async (id) => (await db.query(`select menu, dishes from public.spots where id = '${id}'`)).rows[0];
  const { id } = (await as('authenticated', A, submit({ dish_name: 'Porc braisé', dish_price: 3500, menu }))).rows[0];
  let row = await stored(id);
  assert.deepEqual(row.menu, [menu[0], { name: 'Alloco', price: 500, kind: 'accompagnement' }, menu[2]]);
  assert.deepEqual(row.dishes, [{ name: 'Porc braisé', price: 3500 }]);
  assert.deepEqual((await as('authenticated', A, 'select public.my_spot_menu() as m')).rows[0].m, row.menu);
  assert.equal((await as('authenticated', B, 'select public.my_spot_menu() as m')).rows[0].m, null);
  // Correction avant la mise en ligne : sans « menu » (ancienne version de l'application), le menu reste ; avec, il est remplacé.
  await as('authenticated', A, submit({ address: 'Rue corrigée', dish_name: 'Porc braisé', dish_price: 3500 }));
  assert.equal((await stored(id)).menu.length, 3);
  await as('authenticated', A, submit({ dish_name: 'Porc braisé', dish_price: 3500, menu: [menu[0]] }));
  assert.deepEqual((await stored(id)).menu, [menu[0]]);
  await as('authenticated', A, submit({ dish_name: 'Porc braisé', dish_price: 3500, menu: [] }));
  assert.equal((await stored(id)).menu, null);
  // Un nouveau spot sur le même compte garde son propre menu.
  const other = (await as('authenticated', A, submit({ new: true, name: 'Deuxième', menu: [{ name: 'Poulet', price: 4000 }] }))).rows[0].id;
  assert.deepEqual((await stored(other)).menu, [{ name: 'Poulet', price: 4000 }]);
  assert.equal((await stored(id)).menu, null);
  // Chaque ligne est revérifiée, et rien n'est enregistré si une ligne est mauvaise.
  for (const bad of ['x', [{ name: 'Bière', price: 900, kind: 'alcool' }], [{ name: 'B', price: 900 }], [{ name: 'Eau', price: 50 }], ['Bière'], Array(61).fill({ name: 'Eau', price: 300, kind: 'boisson' })])
    await assert.rejects(as('authenticated', A, submit({ new: true, name: 'Troisième', menu: bad })), /SPOT_INVALIDE menu/, JSON.stringify(bad));
  assert.equal((await db.query(`select count(*)::int as n from public.spots where owner_id = '${A}'`)).rows[0].n, 2);
  await denied(as('authenticated', A, `select public.menu_propre('[]'::jsonb)`));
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

test('plusieurs spots : ajout, spot actif, gestion de chacun, 5 au plus, jamais ceux d’un autre', async () => {
  const { db, as } = await database();
  const add = (patch) => submit({ ...patch, new: true });
  const one = (await as('authenticated', A, submit({ name: 'Premier' }))).rows[0].id;
  await db.exec(`update public.spots set published = true where id = '${one}'`);
  // Un spot en ligne ne change pas ; en ajouter un autre est permis et devient le spot actif.
  await assert.rejects(as('authenticated', A, submit({ name: 'Autre chose' })), /Spot déjà en ligne/);
  const two = (await as('authenticated', A, add({ name: 'Deuxième', commune: 'Marcory' }))).rows[0].id;
  assert.notEqual(one, two);
  assert.deepEqual((await mySpot(as, A)).map((s) => [s.id, s.published]), [[two, false]]);
  const list = async (uid) => (await as('authenticated', uid, 'select * from public.my_spots()')).rows;
  assert.deepEqual((await list(A)).map((s) => [s.id, s.name, s.active]), [[two, 'Deuxième', true], [one, 'Premier', false]]);
  assert.equal((await list(B)).length, 0);
  // Le spot actif peut être corrigé tant qu'il n'est pas en ligne, sans toucher à l'autre.
  assert.equal((await as('authenticated', A, submit({ name: 'Deuxième bis' }))).rows[0].id, two);
  assert.equal((await db.query(`select name from public.spots where id = '${one}'`)).rows[0].name, 'Premier');
  // Changer de spot : l'espace vendeur suit.
  await as('authenticated', A, `select public.vendor_switch_spot('${one}')`);
  assert.deepEqual((await mySpot(as, A)).map((s) => s.id), [one]);
  assert.equal((await as('authenticated', A, 'select public.vendor_space() as s')).rows[0].s.spot.id, one);
  await as('authenticated', A, `select public.vendor_save_phone('+2250700000001')`);
  assert.deepEqual((await db.query(`select id, phone from public.spots where owner_id = '${A}' order by id`)).rows.map((r) => !!r.phone).sort(), [false, true]);
  assert.equal((await db.query(`select phone from public.spots where id = '${one}'`)).rows[0].phone, '+2250700000001');
  // Le spot actif non publié : la gestion est refusée, l'autre reste accessible après un retour.
  await as('authenticated', A, `select public.vendor_switch_spot('${two}')`);
  await assert.rejects(as('authenticated', A, 'select public.vendor_close(null)'), /pas encore en ligne/);
  // Les spots d'un autre compte sont hors de portée.
  await assert.rejects(as('authenticated', B, `select public.vendor_switch_spot('${one}')`), /Spot introuvable/);
  await assert.rejects(as('authenticated', A, `select public.vendor_switch_spot('inconnu')`), /Spot introuvable/);
  await denied(as('anon', null, 'select * from public.my_spots()'));
  await denied(as('authenticated', A, `update public.profiles set active_spot = '${one}'`));
  // Sans choix valable, on retombe sur le plus ancien.
  await db.exec(`update public.profiles set active_spot = 'v-effacé' where id = '${A}'`);
  assert.deepEqual((await mySpot(as, A)).map((s) => s.id), [one]);
  // 5 spots au plus.
  for (const n of [3, 4, 5]) await as('authenticated', A, add({ name: `Spot ${n}` }));
  await assert.rejects(as('authenticated', A, add({ name: 'Sixième' })), /Trop de spots/);
  assert.equal((await list(A)).length, 5);
  // Un autre compte n'est pas touché par la limite.
  assert.equal((await as('authenticated', B, add({ name: 'Chez B' }))).rows.length, 1);
  // L'équipe voit tous les spots d'un utilisateur sans erreur.
  await db.exec(`insert into auth.users (id, phone) values ('${BOSS}', '2250700000009')`);
  await db.exec(`insert into public.admins (user_id, role) values ('${BOSS}', 'admin')`);
  const user = (await as('authenticated', BOSS, `select public.admin_user('${A}') as u`)).rows[0].u;
  assert.equal(user.spots.length, 5);
  assert.ok(user.spot.id);
  const users = (await as('authenticated', BOSS, 'select public.admin_users() as u')).rows[0].u;
  assert.equal(users.find((u) => u.id === A).vendor, true);
});

test('plusieurs spots : un avis ne peut pas viser un spot de son propre compte', async () => {
  const { db, as } = await database();
  const one = (await as('authenticated', A, submit({ name: 'Un' }))).rows[0].id;
  const two = (await as('authenticated', A, submit({ name: 'Deux', new: true }))).rows[0].id;
  await db.exec(`update public.spots set published = true where owner_id = '${A}'`);
  for (const id of [one, two])
    await assert.rejects(as('authenticated', A, `insert into public.reviews (spot_id, stars) values ('${id}', 5)`), /Pas d’avis sur son propre spot/);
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

test('menu complet : accompagnements, boissons et desserts ; seuls les plats alimentent la fiche rapide', async () => {
  const { as, id } = await live();
  const run = (sql) => as('authenticated', A, sql);
  const menu = [
    { name: 'Boisson fraîche', price: 500, kind: 'boisson', note: '33 cl' },
    { name: 'Porc rôti', price: 4000, note: 'Servi avec alloco, frites ou igname' },
    { name: 'Alloco', price: 1000, kind: 'accompagnement' },
    { name: 'Côtes grillées', price: 3500 },
    { name: 'Salade de fruits', price: 800, kind: 'dessert' },
  ];
  await run(`select public.vendor_save_menu(${json(menu)}, 1, 500, 4000)`);
  let shown = (await spots(as)).find((s) => s.id === id);
  assert.deepEqual(shown.menu, menu);
  assert.deepEqual(shown.dishes, [{ name: 'Porc rôti', price: 4000 }, { name: 'Côtes grillées', price: 3500 }]);
  // Une étoile posée sur une boisson (ancienne version de l'application) retombe sur le premier plat.
  await run(`select public.vendor_save_menu(${json(menu)}, 0, 500, 4000)`);
  shown = (await spots(as)).find((s) => s.id === id);
  assert.equal(shown.dishes[0].name, 'Porc rôti');
  // Un menu sans plat : la fiche rapide est vide, le menu reste.
  await run(`select public.vendor_save_menu(${json([menu[0], menu[2]])}, 0, 500, 900)`);
  shown = (await spots(as)).find((s) => s.id === id);
  assert.deepEqual([shown.dishes.length, shown.menu.length], [0, 2]);
  // Chaque ligne est revérifiée : catégorie inconnue, précision trop longue, ligne qui n'est pas un objet, 60 lignes au plus.
  for (const bad of [[{ name: 'Bière', price: 900, kind: 'alcool' }], [{ name: 'Bière', price: 900, kind: 'boisson', note: 'x'.repeat(81) }], ['Bière'], Array(61).fill({ name: 'Eau', price: 300, kind: 'boisson' })])
    await assert.rejects(run(`select public.vendor_save_menu(${json(bad)}, 0, 500, 900)`), /SPOT_INVALIDE menu/);
  await run(`select public.vendor_save_menu(${json(Array(60).fill({ name: 'Eau', price: 300, kind: 'boisson' }))}, 0, 300, 900)`);
  // Une précision vide ou un « plat » écrit en toutes lettres n'ajoute rien de plus.
  await run(`select public.vendor_save_menu(${json([{ name: 'Alloco', price: 1000, kind: 'plat', note: '  ' }])}, 0, 500, 900)`);
  shown = (await spots(as)).find((s) => s.id === id);
  assert.deepEqual(shown.menu, [{ name: 'Alloco', price: 1000 }]);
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
    [Array(61).fill({ name: 'Plat', price: 500 }), 0, 500, 900, 'menu'], [menu, 4, 500, 900, 'menu'], [menu, -1, 500, 900, 'menu'], [menu, 0, 900, 500, 'price'],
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
  assert.deepEqual((await db.query('select public, file_size_limit::int as size, allowed_mime_types as types from storage.buckets where id = \'videos\'')).rows, [{ public: false, size: 20971520, types: ['video/mp4', 'video/quicktime'] }]);
});

test('vidéos : envoi réservé aux vendeurs, chacun dans son dossier, nombre limité', async () => {
  const { as } = await live();
  await refusedByRules(upload(as, null, file(A), 'anon'));
  await refusedByRules(upload(as, B, file(B)));
  await refusedByRules(upload(as, B, file(A)));
  await refusedByRules(upload(as, A, file(B)));
  for (const bad of ['x.mp4', `${A}/../x.mp4`, `${A}/sous/x.mp4`, `${A}/x.exe`]) await refusedByRules(upload(as, A, bad));
  // 6 vidéos par spot, 5 spots au plus : 40 fichiers par compte laissent de la marge aux essais refusés.
  for (let i = 0; i < 40; i++) await upload(as, A, file(A, `v${i}.mp4`));
  await refusedByRules(upload(as, A, file(A, 'v40.mp4')));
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

/* ---------- Étape 6 : administration ---------- */
const BOSS = '00000000-0000-0000-0000-0000000000c1';
const MODO = '00000000-0000-0000-0000-0000000000c2';
const READ = '00000000-0000-0000-0000-0000000000c3';
/** A tient un spot en attente, B est client, l'équipe a trois membres. */
async function team() {
  const { db, as } = await database();
  await db.exec(`insert into auth.users (id, phone, last_sign_in_at) values ('${BOSS}', '2250700000009', now()), ('${MODO}', '2250700000008', null), ('${READ}', '2250700000007', null)`);
  await db.exec(`insert into public.admins (user_id, role) values ('${BOSS}', 'admin'), ('${MODO}', 'moderator'), ('${READ}', 'reader')`);
  const { id } = (await as('authenticated', A, submit())).rows[0];
  const call = async (uid, sql) => (await as('authenticated', uid, `select ${sql} as r`)).rows[0].r;
  return { db, as, id, call };
}
const refusedAdmin = (promise) => assert.rejects(promise, /ADMIN_REFUSE|permission denied/);

test('premier administrateur : script avec son numéro', async () => {
  const { db } = await database();
  // Le fichier peut déjà contenir le vrai numéro de l'administrateur : on le remplace par ceux du test.
  const file = await readFile(new URL('../admin-premier.sql', import.meta.url), 'utf8');
  const script = (n) => file.replace(/numero text := '\d*'/, `numero text := '${n}'`);
  assert.match(file, /numero text := '\d*'/);
  await assert.rejects(db.exec(script('0700000000')), /Aucun compte PorcHub avec le numéro 0700000000/);
  await db.exec(script('0700000001'));
  await db.exec(script('0700000001'));
  assert.deepEqual((await db.query('select user_id, role from public.admins')).rows, [{ user_id: A, role: 'admin' }]);
});

test('administration : fermée aux visiteurs et aux comptes ordinaires', async () => {
  const { as, call } = await team();
  await denied(as('anon', null, 'select public.admin_me()'));
  await denied(as('anon', null, 'select public.admin_spots()'));
  assert.equal(await call(B, 'public.admin_me()'), null);
  for (const sql of ['public.admin_spots()', 'public.admin_users()', 'public.admin_dashboard(7)', 'public.admin_reports()', 'public.admin_settings_read()', `public.admin_user('${A}')`, "public.admin_search('Awa')"])
    await refusedAdmin(call(B, sql));
  for (const table of ['admins', 'admin_log', 'admin_settings', 'notices']) {
    await denied(as('authenticated', B, `select * from public.${table}`));
    await denied(as('authenticated', BOSS, `select * from public.${table}`));
  }
  await denied(as('authenticated', B, `insert into public.admins (user_id, role) values ('${B}', 'admin')`));
  await denied(as('authenticated', B, `select public.admin_check('reader')`));
  await denied(as('authenticated', B, `select public.admin_note('x', 'spot', 'y')`));
  const me = await call(MODO, 'public.admin_me()');
  assert.deepEqual([me.role, me.todo.spots], ['moderator', 1]);
});

test('administration : lecture seule pour le rôle « reader », ni numéro ni action', async () => {
  const { call, id } = await team();
  const list = await call(READ, 'public.admin_spots()');
  assert.equal(list.find((s) => s.id === id).status, 'pending');
  const spot = await call(READ, `public.admin_spot('${id}')`);
  assert.equal(spot.owner_id, A);
  const users = await call(READ, 'public.admin_users()');
  assert.equal(users.find((u) => u.id === A).phone, '07 •• •• 00 01');
  assert.ok(!JSON.stringify(users).includes('0700000001'), 'jamais le numéro entier dans la liste');
  for (const sql of [`public.admin_validate_spot('${id}', null)`, `public.admin_spot_phone('${id}')`, `public.admin_reveal_phone('${A}', 'vérification')`,
    `public.admin_warn('${A}', 'Bonjour')`, `public.admin_suspend_user('${B}', 'spam')`, `public.admin_delete_user('${B}')`, "public.admin_invite('0700000002', 'admin')"])
    await refusedAdmin(call(READ, sql));
  const settings = await call(READ, 'public.admin_settings_read()');
  assert.ok(settings.team.every((m) => m.phone.includes('••')), 'numéros de l’équipe masqués hors administrateur');
});

test('restaurants : validation de la version examinée seulement, refus et suspension avec motif', async () => {
  const { db, as, call, id } = await team();
  const seen = (await call(MODO, `public.admin_spot('${id}')`)).submitted_at;
  // Le vendeur renvoie sa fiche pendant l'examen : la validation est refusée.
  await db.exec(`update public.spots set submitted_at = submitted_at + interval '1 minute' where id = '${id}'`);
  await assert.rejects(call(MODO, `public.admin_validate_spot('${id}', '${seen}')`), /MODIFIE/);
  await assert.rejects(call(MODO, `public.admin_refuse_spot('${id}', 'x')`), /MOTIF/);
  await call(MODO, `public.admin_refuse_spot('${id}', 'Photo floue')`);
  assert.deepEqual((await as('authenticated', A, 'select published, refusal from public.my_spot()')).rows, [{ published: false, refusal: 'Photo floue' }]);
  const now = (await call(MODO, `public.admin_spot('${id}')`)).submitted_at;
  await call(MODO, `public.admin_validate_spot('${id}', '${now}')`);
  assert.ok((await spots(as)).some((s) => s.id === id), 'visible sur la carte');

  await assert.rejects(call(MODO, `public.admin_suspend_spot('${id}', '')`), /MOTIF/);
  await call(MODO, `public.admin_suspend_spot('${id}', 'Adresse fausse')`);
  assert.ok(!(await spots(as)).some((s) => s.id === id), 'retiré de la carte');
  assert.equal((await call(READ, 'public.admin_spots()')).find((s) => s.id === id).status, 'suspended');
  assert.match((await as('authenticated', A, 'select refusal from public.my_spot()')).rows[0].refusal, /suspendu.*Adresse fausse/);
  // Le vendeur corrige et renvoie : le restaurant reste suspendu jusqu'à une nouvelle validation.
  await as('authenticated', A, submit());
  assert.equal((await call(READ, 'public.admin_spots()')).find((s) => s.id === id).status, 'suspended');
  const again = (await call(MODO, `public.admin_spot('${id}')`)).submitted_at;
  await call(MODO, `public.admin_validate_spot('${id}', '${again}')`);
  assert.equal((await call(READ, 'public.admin_spots()')).find((s) => s.id === id).status, 'active');

  const log = (await call(READ, `public.admin_spot('${id}')`)).log.map((l) => l.label);
  for (const label of ['Restaurant refusé', 'Restaurant validé', 'Restaurant suspendu']) assert.ok(log.includes(label), label);
  assert.equal((await call(MODO, `public.admin_spot_phone('${id}')`)), '+2250700000001');
  await call(MODO, `public.admin_save_note('${id}', 'Rencontrée au marché')`);
  assert.equal((await call(READ, `public.admin_spot('${id}')`)).admin_note, 'Rencontrée au marché');
});

test('restaurants : un changement de nom n’est accepté que tel qu’il a été examiné', async () => {
  const { db, as, call, id } = await team();
  await db.exec(`update public.spots set published = true where id = '${id}'`);
  const ask = (name) => as('authenticated', A, `select public.vendor_request_identity(${json({ name, commune: 'Cocody', address: 'Rue des tests' })})`);
  await ask('Nom examiné');
  const seen = (await call(MODO, `public.admin_spot('${id}')`)).pending_identity;
  await ask('Nom glissé après');
  await assert.rejects(call(MODO, `public.admin_identity('${id}', ${json(seen)}, true)`), /MODIFIE/);
  const fresh = (await call(MODO, `public.admin_spot('${id}')`)).pending_identity;
  await call(MODO, `public.admin_identity('${id}', ${json(fresh)}, true)`);
  assert.equal((await spots(as)).find((s) => s.id === id).name, 'Nom glissé après');
});

test('vidéos : l’équipe les regarde, les approuve, les refuse ou les supprime', async () => {
  const { db, as, call, id } = await team();
  await db.exec(`update public.spots set published = true where id = '${id}'`);
  for (const n of ['a.mp4', 'b.mp4', 'c.mp4']) { await upload(as, A, file(A, n)); await add(as, A, file(A, n)); }
  assert.deepEqual(await readable(as, 'authenticated', READ), [file(A, 'a.mp4'), file(A, 'b.mp4'), file(A, 'c.mp4')]);
  assert.deepEqual(await readable(as, 'authenticated', B), []);
  const queue = await call(READ, 'public.admin_videos()');
  assert.deepEqual(queue.map((v) => [v.spot_id, v.rank]), [[id, 1], [id, 2], [id, 3]]);
  await refusedAdmin(call(READ, `public.admin_video_decide('${queue[0].id}', true, '')`));
  await call(MODO, `public.admin_video_decide('${queue[0].id}', true, '')`);
  await assert.rejects(call(MODO, `public.admin_video_decide('${queue[1].id}', false, '')`), /MOTIF/);
  await call(MODO, `public.admin_video_decide('${queue[1].id}', false, 'Vidéo trop sombre')`);
  await assert.rejects(call(MODO, `public.admin_video_decide('${queue[1].id}', true, '')`), /Vidéo introuvable/);
  assert.deepEqual((await as('anon', null, `select path from public.spot_media('${id}')`)).rows.map((r) => r.path), [file(A, 'a.mp4')]);
  assert.deepEqual((await as('authenticated', A, 'select status, refusal from public.vendor_videos() order by created_at')).rows.map((r) => [r.status, r.refusal]),
    [['approved', ''], ['refused', 'Vidéo trop sombre'], ['pending', '']]);
  // Un lecteur ne peut pas effacer de fichier ; un modérateur oui.
  assert.equal((await as('authenticated', READ, 'delete from storage.objects')).affectedRows, 0);
  const path = await call(MODO, `public.admin_delete_video('${queue[2].id}')`);
  assert.equal((await as('authenticated', MODO, `delete from storage.objects where name = '${path}'`)).affectedRows, 1);
  assert.equal((await call(READ, 'public.admin_videos()')).length, 0);
});

test('avis : seuls les avis signalés ou sensibles attendent l’équipe ; garder, masquer, supprimer', async () => {
  const { db, as, call } = await team();
  await as('authenticated', B, publish(1, 'Une vraie arnaque ici'));
  await as('authenticated', A, publish(5, 'Excellent'));
  const queue = await call(READ, 'public.admin_reviews()');
  assert.deepEqual(queue.map((r) => [r.body, r.sensitive, r.reports]), [['Une vraie arnaque ici', true, 0]]);
  const [mine] = (await db.query(`select id from public.reviews where user_id = '${A}'`)).rows;
  await as('authenticated', B, `insert into public.reports (spot_id, review_id, reason) values ('${AWA}', '${mine.id}', 'Faux avis')`);
  assert.equal((await call(READ, 'public.admin_reviews()')).length, 2);
  await call(MODO, `public.admin_review_decide('${mine.id}', true, '')`);
  assert.equal((await call(READ, 'public.admin_reports()')).length, 0, 'le signalement est réglé avec l’avis gardé');
  // Modifié après avoir été gardé : il revient s'il reste signalé ou sensible.
  await as('authenticated', A, `update public.reviews set body = 'Excellent, pas une arnaque' where user_id = '${A}'`);
  assert.equal((await call(READ, 'public.admin_reviews()')).length, 2);
  const flagged = (await call(READ, 'public.admin_reviews()')).find((r) => r.author_id === B);
  await assert.rejects(call(MODO, `public.admin_review_decide('${flagged.id}', false, '')`), /MOTIF/);
  await call(MODO, `public.admin_review_decide('${flagged.id}', false, 'Propos insultants')`);
  assert.equal((await others(as, 'anon', null)).length, 1, 'l’avis masqué n’est plus public');
  // Masqué : l'auteur ne peut ni l'effacer ni le réécrire pour le republier.
  assert.equal((await as('authenticated', B, `delete from public.reviews where user_id = '${B}'`)).affectedRows, 0);
  await call(MODO, `public.admin_delete_review('${mine.id}')`);
  assert.equal((await db.query(`select * from public.reviews where id = '${mine.id}'`)).rows.length, 0);
  assert.equal((await call(READ, 'public.admin_reviews()')).length, 0);
});

test('signalements : retirer, avertir l’auteur par un message dans l’app, rejeter', async () => {
  const { db, as, call, id } = await team();
  await db.exec(`update public.spots set published = true where id = '${id}'`);
  await as('authenticated', B, `insert into public.reviews (spot_id, stars, body) values ('${id}', 1, 'Nul')`);
  const [review] = (await db.query(`select id from public.reviews where user_id = '${B}'`)).rows;
  await as('authenticated', A, `insert into public.reports (spot_id, review_id, reason) values ('${id}', '${review.id}', 'Faux avis')`);
  await as('anon', null, `insert into public.reports (spot_id, reason) values ('${id}', 'Adresse fausse')`);
  await as('anon', null, `insert into public.reports (spot_id, reason) values ('${AWA}', 'Spot fermé définitivement')`);
  await denied(as('authenticated', B, `insert into public.reports (spot_id, reason, status) values ('${id}', 'Adresse fausse', 'rejected')`));
  const list = await call(READ, 'public.admin_reports()');
  assert.equal(list.length, 3);
  const onReview = list.find((r) => r.review_id);
  assert.deepEqual([onReview.reporter, onReview.reporter_vendor, onReview.review_text, onReview.review_author], ['Utilisateur', true, 'Nul', 'Utilisateur']);

  await assert.rejects(call(MODO, `public.admin_report_decide(${onReview.id}, 'warn', '')`), /MOTIF/);
  await call(MODO, `public.admin_report_decide(${onReview.id}, 'warn', 'Merci de rester courtois.')`);
  const notices = async (uid) => (await as('authenticated', uid, 'select id, message from public.my_notices()')).rows;
  const [notice] = await notices(B);
  assert.equal(notice.message, 'Merci de rester courtois.');
  assert.deepEqual(await notices(A), [], 'chacun ne voit que ses messages');
  await as('authenticated', A, `select public.seen_notice('${notice.id}')`);
  assert.equal((await notices(B)).length, 1, 'un autre compte ne peut pas le marquer lu');
  await as('authenticated', B, `select public.seen_notice('${notice.id}')`);
  assert.deepEqual(await notices(B), []);

  const address = list.find((r) => r.reason === 'Adresse fausse');
  await call(MODO, `public.admin_report_decide(${address.id}, 'remove', '')`);
  assert.ok(!(await spots(as)).some((s) => s.id === id), 'restaurant retiré de la carte');
  const closed = list.find((r) => r.spot_id === AWA);
  await assert.rejects(call(MODO, `public.admin_report_decide(${closed.id}, 'piratage', '')`), /ACTION/);
  await call(MODO, `public.admin_report_decide(${closed.id}, 'reject', '')`);
  await assert.rejects(call(MODO, `public.admin_report_decide(${closed.id}, 'reject', '')`), /Signalement introuvable/);
  assert.deepEqual(await call(READ, 'public.admin_reports()'), []);
});

test('utilisateurs : numéro sur motif journalisé, avertissement, suspension et suppression', async () => {
  const { db, as, call, id } = await team();
  await db.exec(`update public.spots set published = true where id = '${id}'`);
  await assert.rejects(call(MODO, `public.admin_reveal_phone('${B}', 'oui')`), /MOTIF/);
  assert.equal(await call(MODO, `public.admin_reveal_phone('${B}', 'Vérifier un faux avis')`), '+2250700000002');
  assert.deepEqual((await db.query(`select action, detail from public.admin_log where target_id = '${B}'`)).rows, [{ action: 'Numéro consulté', detail: 'Vérifier un faux avis' }]);

  await call(MODO, `public.admin_warn('${B}', 'Attention aux propos.')`);
  assert.equal((await as('authenticated', B, 'select message from public.my_notices()')).rows[0].message, 'Attention aux propos.');

  // Suspension : réservée aux administrateurs, jamais sur un membre de l'équipe.
  await refusedAdmin(call(MODO, `public.admin_suspend_user('${B}', 'Faux avis')`));
  await assert.rejects(call(BOSS, `public.admin_suspend_user('${MODO}', 'test')`), /EQUIPE/);
  await assert.rejects(call(BOSS, `public.admin_suspend_user('${BOSS}', 'test')`), /EQUIPE/);
  await call(BOSS, `public.admin_suspend_user('${B}', 'Faux avis en série')`);
  await assert.rejects(as('authenticated', B, publish(5)), /Compte suspendu/);
  await assert.rejects(as('authenticated', B, `insert into public.reports (spot_id, reason) values ('${AWA}', 'Adresse fausse')`), /Compte suspendu/);
  await call(BOSS, `public.admin_suspend_user('${A}', 'Fausse fiche')`);
  // Suspendre un vendeur retire aussi sa fiche de la carte ; il voit le motif sur sa fiche.
  assert.deepEqual((await db.query(`select published, suspended_at is not null as suspendu, refusal from public.spots where owner_id = '${A}'`)).rows,
    [{ published: false, suspendu: true, refusal: 'Compte suspendu par l’équipe PorcHub : Fausse fiche' }]);
  await assert.rejects(as('authenticated', A, `select public.vendor_save_phone('')`), /Spot pas encore en ligne/);
  await upload(as, A, file(A));
  await assert.rejects(add(as, A, file(A)), /Compte suspendu/);
  assert.equal((await call(READ, `public.admin_user('${B}')`)).suspended, true);
  await call(BOSS, `public.admin_unsuspend_user('${B}')`);
  await as('authenticated', B, publish(5, 'Super'));

  const detail = await call(READ, `public.admin_user('${B}')`);
  assert.deepEqual([detail.reviews, detail.phone, detail.suspended], [1, '07 •• •• 00 02', false]);
  assert.ok(detail.history.some((h) => h.label === 'Avis 5 étoiles sur Chez Tantie Awa'));
  assert.ok(!detail.history.some((h) => /Numéro consulté/.test(h.label)));

  await refusedAdmin(call(MODO, `public.admin_delete_user('${B}')`));
  await assert.rejects(call(BOSS, `public.admin_delete_user('${READ}')`), /EQUIPE/);
  await call(BOSS, `public.admin_delete_user('${A}')`);
  assert.equal((await db.query(`select * from auth.users where id = '${A}'`)).rows.length, 0);
  assert.equal((await db.query(`select * from public.spots where id = '${id}'`)).rows.length, 0, 'le restaurant part avec le compte');
  assert.ok((await db.query(`select * from public.admin_log where action = 'Compte supprimé'`)).rows.length);
});

test('équipe et réglages : réservés à l’administrateur, sans pouvoir se retirer soi-même', async () => {
  const { call } = await team();
  await refusedAdmin(call(MODO, "public.admin_invite('0700000002', 'moderator')"));
  await assert.rejects(call(BOSS, "public.admin_invite('0799999999', 'moderator')"), /INCONNU/);
  await assert.rejects(call(BOSS, "public.admin_invite('12', 'moderator')"), /NUMERO/);
  await assert.rejects(call(BOSS, "public.admin_invite('0700000002', 'roi')"), /ROLE/);
  await call(BOSS, "public.admin_invite('+225 07 00 00 00 02', 'reader')");
  assert.equal((await call(B, 'public.admin_me()')).role, 'reader');
  await assert.rejects(call(BOSS, `public.admin_set_role('${BOSS}', 'reader')`), /SOI/);
  await call(BOSS, `public.admin_set_role('${B}', 'moderator')`);
  await call(BOSS, `public.admin_set_role('${B}', null)`);
  assert.equal(await call(B, 'public.admin_me()'), null);

  const team_ = (await call(BOSS, 'public.admin_settings_read()')).team;
  assert.equal(team_.find((m) => m.id === BOSS).phone, '+2250700000009');
  await refusedAdmin(call(MODO, `public.admin_save_setting('density_min', '6')`));
  await call(BOSS, `public.admin_save_setting('density_min', '6')`);
  await assert.rejects(call(BOSS, `public.admin_save_setting('density_min', '0')`), /REGLAGE/);
  await assert.rejects(call(BOSS, `public.admin_save_setting('refusal_reasons', '["ok", 3]')`), /REGLAGE/);
  await assert.rejects(call(BOSS, `public.admin_save_setting('pirate', '[]')`), /REGLAGE/);
  await call(BOSS, `public.admin_save_setting('refusal_reasons', '["Vidéo floue", "Doublon"]')`);
  const read = (await call(READ, 'public.admin_settings_read()')).settings;
  assert.deepEqual([read.density_min, read.refusal_reasons], [6, ['Vidéo floue', 'Doublon']]);
  assert.equal((await call(BOSS, 'public.admin_communes()')).density_min, 6);
  await call(MODO, `public.admin_save_alerts('{"spots": false, "videos": true, "pirate": 1}')`);
  assert.deepEqual((await call(MODO, 'public.admin_me()')).alerts, { spots: false, videos: true, reports: false });
});

test('tableau de bord, communes et recherche', async () => {
  const { db, as, call, id } = await team();
  await db.exec(`update public.spots set published = true where id = '${id}'`);
  await as('anon', null, `select public.record_event('${id}', 'view')`);
  await as('anon', null, `select public.record_event('${id}', 'call')`);
  const d = await call(READ, 'public.admin_dashboard(7)');
  assert.deepEqual([d.days, d.spots, d.active, d.users, d.views, d.contacts, d.series.length], [7, 1, 14, 6, 1, 1, 7]);
  assert.equal(d.top[0].id, id);
  assert.equal((await call(READ, 'public.admin_dashboard(999)')).days, 7);
  const communes = await call(READ, 'public.admin_communes()');
  assert.deepEqual(communes.rows.find((r) => r.commune === 'Cocody'), { commune: 'Cocody', spots: 5, real: 1, pending: 0, views: 1 });
  await db.exec(`update public.profiles set display_name = 'Aya' where id = '${B}'`);
  const found = await call(READ, "public.admin_search('aya')");
  assert.deepEqual(found.users.map((u) => u.id), [B]);
  assert.deepEqual((await call(READ, "public.admin_search('tantie')")).spots.map((s) => s.id), [AWA]);
  assert.deepEqual((await call(READ, "public.admin_search('%')")).spots, [], 'les jokers sont pris à la lettre');
});

test('SMS : au plus 3 codes par numéro et par 24 h, et personne d’autre que le serveur n’y touche', async () => {
  const { db, as } = await database();
  const phone = 'tel:+2250700000001';
  const ask = async () => (await db.query(`select public.sms_autorise('${phone}') as ok`)).rows[0].ok;
  assert.deepEqual([await ask(), await ask(), await ask(), await ask()], [true, true, true, false]);
  assert.equal((await db.query(`select public.sms_autorise('tel:+2250500000002') as ok`)).rows[0].ok, true);
  await db.query(`update public.sms_envois set sent_at = now() - interval '25 hours' where phone = '${phone}'`);
  assert.equal(await ask(), true);
  for (const role of ['anon', 'authenticated']) {
    await denied(as(role, A, 'select * from public.sms_envois'));
    await denied(as(role, A, `select public.sms_autorise('${phone}')`));
  }
});

test('vendeur : numéro prouvé par une connexion par code WhatsApp, exigé pour le spot une fois l’interrupteur allumé', async () => {
  const { db, as } = await database();
  const otp = (uid) => db.exec(`select set_config('test.jwt', '{"amr":[{"method":"otp","timestamp":1}]}', false)`).then(() => as('authenticated', uid, 'select public.mark_phone_verified()'));
  const password = (uid) => db.exec(`select set_config('test.jwt', '{"amr":[{"method":"password","timestamp":1}]}', false)`).then(() => as('authenticated', uid, 'select public.mark_phone_verified()'));
  const verified = async (uid) => (await db.query(`select phone_verified, verified_phone from public.profiles where id = '${uid}'`)).rows[0];

  // Interrupteur éteint : rien ne change.
  await as('authenticated', A, submit());
  await db.exec(`delete from public.spots where owner_id = '${A}'`);
  await db.exec(`update public.server_flags set enabled = true where key = 'verif_numero'`);
  await assert.rejects(as('authenticated', A, submit()), /NUMERO_A_VERIFIER/);

  await assert.rejects(password(A), /CODE_REQUIS/); // ancienne connexion par mot de passe : ne prouve rien
  await assert.rejects(as('authenticated', null, 'select public.mark_phone_verified()'), /Connexion requise/);
  await denied(as('anon', null, 'select public.mark_phone_verified()'));
  assert.equal((await verified(A)).phone_verified, false);
  await otp(A);
  assert.deepEqual(await verified(A), { phone_verified: true, verified_phone: '+2250700000001' });
  await as('authenticated', A, submit());

  // Un compte e-mail (client) n'a pas de numéro à prouver, même connecté par code.
  await db.exec(`update auth.users set email = 'aya@example.com', phone = null where id = '${B}'`);
  await assert.rejects(otp(B), /NUMERO_INVALIDE/);
  await assert.rejects(as('authenticated', B, submit()), /NUMERO_A_VERIFIER/);
  for (const role of ['anon', 'authenticated']) await denied(as(role, B, 'select * from public.server_flags'));
  await denied(as('authenticated', B, `update public.profiles set phone_verified = true, verified_phone = 'x'`));
  await db.exec(`select set_config('test.jwt', '', false)`);
});

test('vidéos R2 : interrupteur éteint = comme avant ; allumé, la vidéo n’a plus besoin de Supabase Storage', async () => {
  const { db, as, id } = await live();
  // Éteint : un fichier absent de Supabase Storage est toujours refusé.
  await assert.rejects(add(as, A, file(A, 'r2.mp4')), /VIDEO_INVALIDE file/);

  await db.exec("update public.server_flags set enabled = true where key = 'videos_r2'");
  const video = (await as('authenticated', A, `select public.vendor_add_video('${file(A, 'r2.mp4')}', 'Porc', 12, 5000000) as id`)).rows[0].id;
  assert.deepEqual((await db.query(`select r2, size::int as size from public.spot_videos where id = '${video}'`)).rows, [{ r2: true, size: 5000000 }]);
  // Un chemin qui n'est pas dans son dossier reste refusé, et la taille doit rester raisonnable.
  await assert.rejects(as('authenticated', A, `select public.vendor_add_video('${file(B, 'r2.mp4')}', 'Porc', 12)`), /VIDEO_INVALIDE file/);
  assert.equal((await as('authenticated', A, `select public.vendor_add_video('${file(A, 'r3.mp4')}', 'Porc', 12, 999999999) as id`)).rows.length, 1);
  assert.equal((await db.query(`select size from public.spot_videos where path = '${file(A, 'r3.mp4')}'`)).rows[0].size, null);

  // En attente : personne ne la lit ; approuvée : tout le monde.
  const media = async () => (await as('anon', null, `select path from public.spot_media('${id}')`)).rows.map((r) => r.path);
  assert.deepEqual(await media(), []);
  assert.equal((await as('anon', null, `select public.video_is_public('${file(A, 'r2.mp4')}') as p`)).rows[0].p, false);
  await db.exec(`update public.spot_videos set status = 'approved' where id = '${video}'`);
  assert.deepEqual(await media(), [file(A, 'r2.mp4')]);
  assert.equal((await as('anon', null, `select public.video_is_public('${file(A, 'r2.mp4')}') as p`)).rows[0].p, true);

  // Le Worker lit le niveau d'équipe : aucun pour un vendeur, rien pour un visiteur.
  assert.equal((await as('authenticated', A, 'select public.video_equipe() as n')).rows[0].n, 0);
  await denied(as('anon', null, 'select public.video_equipe()'));
});

test('communes : les 13 du district d’Abidjan sont acceptées, une commune inconnue est refusée', async () => {
  const { db, as } = await database();
  const C = '00000000-0000-0000-0000-00000000000c';
  const D = '00000000-0000-0000-0000-00000000000d';
  await db.exec(`insert into auth.users (id, phone) values ('${C}', '2250700000003'), ('${D}', '2250700000004')`);
  for (const [uid, commune] of [[A, 'Songon'], [B, 'Anyama'], [C, 'Bingerville']]) {
    const { id } = (await as('authenticated', uid, submit({ commune }))).rows[0];
    assert.match(id, /^v-[0-9a-f]{32}$/);
    assert.equal((await mySpot(as, uid))[0].commune, commune);
  }
  await assert.rejects(as('authenticated', D, submit({ commune: 'Paris' })), /commune/i);
  // La page « Communes » de l'équipe les liste aussi.
  const def = (await db.query("select pg_get_functiondef('public.admin_communes()'::regprocedure) as d")).rows[0].d;
  for (const name of ['Anyama', 'Bingerville', 'Songon']) assert.ok(def.includes(`'${name}'`), name);
});

test('photo de profil : chacun envoie, voit et retire seulement la sienne', async () => {
  const { db, as } = await database();
  const insert = (role, uid, name) => as(role, uid, `insert into storage.objects (bucket_id, name) values ('avatars', '${name}')`);
  await insert('authenticated', A, `${A}/avatar.jpg`);
  // Pas dans le dossier de quelqu'un d'autre, ni sous un autre nom.
  await assert.rejects(insert('authenticated', A, `${B}/avatar.jpg`), /row-level security/);
  await assert.rejects(insert('authenticated', A, `${A}/autre.jpg`), /row-level security/);
  await assert.rejects(insert('anon', null, `${A}/avatar.jpg`), /(row-level security|permission denied)/);
  await db.exec(`reset role; insert into storage.objects (bucket_id, name) values ('avatars', '${B}/avatar.jpg')`);
  // Chacun ne voit que la sienne ; un visiteur sans compte n'en voit aucune.
  assert.deepEqual((await as('authenticated', A, "select name from storage.objects where bucket_id = 'avatars'")).rows.map((r) => r.name), [`${A}/avatar.jpg`]);
  assert.equal((await as('anon', null, "select name from storage.objects where bucket_id = 'avatars'")).rows.length, 0);
  // Retirer : la sienne seulement.
  await as('authenticated', A, `delete from storage.objects where bucket_id = 'avatars' and name = '${B}/avatar.jpg'`);
  await db.exec('reset role');
  assert.equal((await db.query("select count(*)::int as n from storage.objects where bucket_id = 'avatars'")).rows[0].n, 2);
  await as('authenticated', A, `delete from storage.objects where bucket_id = 'avatars' and name = '${A}/avatar.jpg'`);
  await db.exec('reset role');
  assert.equal((await db.query("select count(*)::int as n from storage.objects where bucket_id = 'avatars'")).rows[0].n, 1);
  // Le dossier est privé, limité à 2 Mo et aux images.
  const bucket = (await db.query("select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'avatars'")).rows[0];
  assert.equal(bucket.public, false);
  assert.equal(Number(bucket.file_size_limit), 2097152);
  assert.ok(bucket.allowed_mime_types.every((m) => m.startsWith('image/')));
});

/* ---------- Notifications push ---------- */
test('push : jetons privés, un téléphone passe au dernier compte connecté, chacun retire le sien', async () => {
  const { db, as } = await database();
  const T1 = 'ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]';
  await denied(as('authenticated', A, 'select * from public.push_tokens'));
  await denied(as('authenticated', A, `insert into public.push_tokens (token, user_id) values ('${T1}', '${A}')`));
  await denied(as('authenticated', A, 'select * from public.push_outbox'));
  await denied(as('authenticated', A, 'select * from public.push_settings'));
  await denied(as('anon', null, `select public.register_push_token('${T1}', 'ios')`));
  await denied(as('authenticated', A, "select public.push_enqueue('" + A + "', 'x', 'y', '{}')"));
  await as('authenticated', A, `select public.register_push_token('${T1}', 'ios')`);
  await as('authenticated', A, `select public.register_push_token('${T1}', 'ios')`); // idempotent
  assert.deepEqual((await db.query('select user_id, platform from public.push_tokens')).rows, [{ user_id: A, platform: 'ios' }]);
  await assert.rejects(as('authenticated', A, "select public.register_push_token('court', 'ios')"), /check/i);
  await assert.rejects(as('authenticated', A, `select public.register_push_token('${T1}', 'windows')`), /check/i);
  await as('authenticated', B, `select public.unregister_push_token('${T1}')`); // pas le sien : sans effet
  assert.equal((await db.query('select count(*)::int as n from public.push_tokens')).rows[0].n, 1);
  await as('authenticated', B, `select public.register_push_token('${T1}', 'ios')`); // même téléphone, autre compte
  assert.deepEqual((await db.query('select user_id from public.push_tokens')).rows, [{ user_id: B }]);
  await as('authenticated', B, `select public.unregister_push_token('${T1}')`);
  assert.equal((await db.query('select count(*)::int as n from public.push_tokens')).rows[0].n, 0);
});

test('push : chaque événement met une notification en file pour la bonne personne, et rien sans téléphone enregistré', async () => {
  const { db, as } = await database();
  const TA = 'ExponentPushToken[vendeurvendeurvendeur]';
  const TB = 'ExponentPushToken[clientclientclientcli]';
  const outbox = async () => (await db.query('select user_id, title, body, data from public.push_outbox order by id')).rows;
  await db.exec(`update public.spots set owner_id = '${A}' where id = '${AWA}'`);

  // Aucun téléphone enregistré : rien en file.
  await db.exec(`update public.spots set published = false where id = '${AWA}'; update public.spots set published = true where id = '${AWA}'`);
  assert.equal((await outbox()).length, 0);

  await as('authenticated', A, `select public.register_push_token('${TA}', 'ios')`);
  await as('authenticated', B, `select public.register_push_token('${TB}', 'android')`);

  // Spot mis en ligne, puis refusé / à corriger.
  await db.exec(`update public.spots set published = false where id = '${AWA}'; update public.spots set published = true where id = '${AWA}'`);
  await db.exec(`update public.spots set published = false, refusal = 'Adresse imprécise' where id = '${AWA}'`);
  await db.exec(`update public.spots set published = true, refusal = '' where id = '${AWA}'`);
  let rows = await outbox();
  assert.deepEqual(rows.map((r) => [r.user_id, r.title]), [[A, 'Ton spot est en ligne'], [A, 'Ton spot est à corriger'], [A, 'Ton spot est en ligne']]);
  assert.equal(rows[1].body, 'Adresse imprécise');
  assert.deepEqual(rows[0].data, { kind: 'spot', id: AWA });
  await db.exec('delete from public.push_outbox');

  // Nouvel avis d'un client → le vendeur.
  await as('authenticated', B, publish(4, 'Très tendre'));
  rows = await outbox();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].user_id, A);
  assert.equal(rows[0].title, 'Nouvel avis 4 étoiles');
  assert.match(rows[0].body, /Très tendre/);
  assert.equal(rows[0].data.kind, 'reviews');
  const review = rows[0].data.id;
  await db.exec('delete from public.push_outbox');
  await assert.rejects(as('authenticated', A, publish(5)), /propre spot/); // le vendeur ne note pas son spot : donc aucun doublon à se notifier
  assert.equal((await outbox()).length, 0);

  // Réponse du vendeur → l'auteur de l'avis.
  await as('authenticated', A, `select public.vendor_reply('${review}', 'Merci beaucoup !')`);
  rows = await outbox();
  assert.deepEqual(rows.map((r) => [r.user_id, r.title, r.data]), [[B, 'Réponse à ton avis', { kind: 'reply', id: AWA }]]);
  await as('authenticated', A, `select public.vendor_reply('${review}', 'Merci beaucoup !')`); // même texte : pas de doublon
  assert.equal((await outbox()).length, 1);
  await db.exec('delete from public.push_outbox');

  // Vidéo publiée ou refusée → le vendeur, pas pour « en attente ».
  const { rows: [{ id: video }] } = await db.query(`insert into public.spot_videos (spot_id, owner_id, path, caption, duration) values ('${AWA}', '${A}', '${A}/v9.mp4', 'Porc du jour', 10) returning id`);
  assert.equal((await outbox()).length, 0);
  await db.exec(`update public.spot_videos set status = 'approved' where id = '${video}'`);
  await db.exec(`update public.spot_videos set status = 'refused', refusal = 'Trop sombre' where id = '${video}'`);
  rows = await outbox();
  assert.deepEqual(rows.map((r) => [r.user_id, r.title, r.body]), [[A, 'Ta vidéo est publiée', 'Porc du jour'], [A, 'Une vidéo n’est pas passée', 'Trop sombre']]);
  assert.deepEqual(rows[0].data, { kind: 'video', id: video });
  await db.exec('delete from public.push_outbox');

  // Téléphone retiré : plus rien en file pour ce compte.
  await as('authenticated', A, `select public.unregister_push_token('${TA}')`);
  await db.exec(`update public.spot_videos set status = 'approved' where id = '${video}'`);
  assert.equal((await outbox()).length, 0);
});

test('push clients : nouveau spot dans ma commune, nouvelle vidéo et suspension d’un favori, réglage favoris', async () => {
  const { db, as } = await database();
  const TA = 'ExponentPushToken[vendeurvendeurvendeur]';
  const TB = 'ExponentPushToken[clientclientclientcli]';
  const TC = 'ExponentPushToken[autreautreautreautre1]';
  const outbox = async () => (await db.query('select user_id, title, body from public.push_outbox order by id')).rows;
  const commune = (await db.query(`select commune from public.spots where id = '${AWA}'`)).rows[0].commune;
  await db.exec(`update public.spots set owner_id = '${A}', is_test = false, published = false, published_at = null where id = '${AWA}'`);
  await as('authenticated', A, `select public.register_push_token('${TA}', 'ios', '${commune}', true)`);
  await as('authenticated', B, `select public.register_push_token('${TB}', 'ios', '${commune}', true)`);
  await db.exec(`insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000c0') on conflict do nothing`);
  const C = '00000000-0000-0000-0000-0000000000c0';
  await as('authenticated', C, `select public.register_push_token('${TC}', 'android', 'Yopougon-ailleurs', true)`);
  // D n'a choisi aucune commune : il reçoit la version « pas loin de chez toi ».
  const D = '00000000-0000-0000-0000-0000000000d0';
  await db.exec(`insert into auth.users (id) values ('${D}') on conflict do nothing`);
  await as('authenticated', D, `select public.register_push_token('ExponentPushToken[sanscommunesanscommune1]', 'ios', '', true)`);

  // Première mise en ligne : seuls les téléphones de la commune (pas le vendeur) reçoivent « nouveau spot ».
  await db.exec(`update public.spots set published = true where id = '${AWA}'`);
  let rows = await outbox();
  assert.deepEqual(rows.map((r) => [r.user_id, r.title]), [[A, 'Ton spot est en ligne'], [B, 'Nouveau : ' + (await db.query(`select name from public.spots where id='${AWA}'`)).rows[0].name], [D, 'Nouveau : ' + (await db.query(`select name from public.spots where id='${AWA}'`)).rows[0].name]]);
  assert.match(rows[1].body, /dans ta commune/);
  assert.match(rows[2].body, /pas loin de chez toi/);
  await db.exec('delete from public.push_outbox');

  // Remise en ligne plus tard : pas de nouvelle annonce aux clients.
  await db.exec(`update public.spots set published = false where id = '${AWA}'; update public.spots set published = true where id = '${AWA}'`);
  assert.deepEqual((await outbox()).map((r) => r.user_id), [A]);
  await db.exec('delete from public.push_outbox');

  // C met le spot en favori ; B non.
  await db.exec(`insert into public.libraries (user_id, lists) values ('${C}', '[{"id":"preferes","name":"Mes préférés","spotIds":["${AWA}"]}]')`);
  const { rows: [{ id: video }] } = await db.query(`insert into public.spot_videos (spot_id, owner_id, path, caption, duration) values ('${AWA}', '${A}', '${A}/v1.mp4', 'Porc du jour', 10) returning id`);
  await db.exec(`update public.spot_videos set status = 'approved' where id = '${video}'`);
  rows = await outbox();
  assert.deepEqual(rows.map((r) => [r.user_id, r.title]), [[A, 'Ta vidéo est publiée'], [C, 'Nouvelle vidéo chez ' + (await db.query(`select name from public.spots where id='${AWA}'`)).rows[0].name]]);
  await db.exec('delete from public.push_outbox');

  // Réglage « favoris » coupé : plus de nouveautés ni d'alerte de suspension pour C.
  await as('authenticated', C, `select public.register_push_token('${TC}', 'android', 'Yopougon-ailleurs', false)`);
  await db.exec(`update public.spot_videos set status = 'refused' where id = '${video}'; update public.spot_videos set status = 'approved' where id = '${video}'`);
  assert.ok((await outbox()).every((r) => r.user_id !== C));
  await db.exec('delete from public.push_outbox');
  await as('authenticated', C, `select public.register_push_token('${TC}', 'android', 'Yopougon-ailleurs', true)`);

  // Favori suspendu → C est prévenu.
  await db.exec(`update public.spots set published = false, suspended_at = now(), refusal = 'Suspendu' where id = '${AWA}'`);
  rows = await outbox();
  assert.ok(rows.some((r) => r.user_id === C && r.title === 'Un de tes favoris est indisponible'));
  assert.ok(rows.every((r) => r.user_id !== B)); // B n'a pas ce spot en favori
});

/* ---------- Offres du jour ---------- */
test('offres : seul le vendeur d’un spot en ligne publie ; réduction en francs ou prix barré ; une seule offre active ; 5 par jour ; lecture publique', async () => {
  const { db, as } = await database();
  await db.exec(`update public.spots set owner_id = '${A}', is_test = false, published = true where id = '${AWA}'`);
  // publish(qui, titre, ancien prix, nouveau prix, réduction, durée)
  const publish = (who, title, old = 'null', price = 'null', discount = '1000', hours = 6) => as('authenticated', who, `select public.vendor_offer_publish('${title}', 'Sur place', ${old}, ${price}, ${discount}, ${hours})`);
  await denied(as('anon', null, "select public.vendor_offer_publish('Offre', '', null, null, 1000, 6)"));
  await denied(as('authenticated', A, 'select * from public.offers'));
  await assert.rejects(publish(B, 'Offre pirate'), /pas encore en ligne/);
  await assert.rejects(publish(A, 'ab'), /SPOT_INVALIDE/);
  await assert.rejects(publish(A, 'Offre', 'null', 'null', '1000', 5), /SPOT_INVALIDE/); // durée non proposée
  await assert.rejects(publish(A, 'Offre', 'null', 'null', 'null'), /SPOT_INVALIDE/); // aucun avantage annoncé
  await assert.rejects(publish(A, 'Offre', 'null', 'null', '10'), /SPOT_INVALIDE/); // moins de 50 F : pas une vraie offre
  await assert.rejects(publish(A, 'Offre', '5000', '5000', 'null'), /SPOT_INVALIDE/); // le nouveau prix doit être plus bas
  await assert.rejects(publish(A, 'Offre', '5000', '6000', 'null'), /SPOT_INVALIDE/);
  await assert.rejects(publish(A, 'Offre', '5000', 'null', 'null'), /SPOT_INVALIDE/); // il manque un prix
  await assert.rejects(publish(A, 'Offre', '5000', '4000', '1000'), /SPOT_INVALIDE/); // l'un ou l'autre, pas les deux
  assert.equal((await as('anon', null, 'select * from public.active_offers()')).rows.length, 0);

  await publish(A, 'Braisé', 'null', 'null', '1000');
  await publish(A, 'Menu du soir', '5000', '4000', 'null', 3); // remplace la première ; réduction calculée : 1 000 F
  let rows = (await as('anon', null, 'select * from public.active_offers()')).rows;
  assert.deepEqual(rows.map((r) => [r.spot_id, r.title, r.old_price, r.price, r.discount]), [[AWA, 'Menu du soir', 5000, 4000, 1000]]);
  const mine = (await as('authenticated', A, 'select * from public.vendor_my_offer()')).rows;
  assert.equal(mine[0].title, 'Menu du soir');
  assert.equal((await as('authenticated', B, 'select 1 from public.vendor_my_offer()').catch(() => ({ rows: [] }))).rows.length, 0);

  await db.exec(`update public.spots set published = false where id = '${AWA}'`);
  assert.equal((await as('anon', null, 'select * from public.active_offers()')).rows.length, 0);
  await db.exec(`update public.spots set published = true where id = '${AWA}'`);
  assert.equal((await as('anon', null, 'select * from public.active_offers()')).rows.length, 1);

  await db.exec(`update public.offers set ends_at = now() - interval '1 minute'`);
  assert.equal((await as('anon', null, 'select * from public.active_offers()')).rows.length, 0);
  assert.equal((await as('authenticated', A, 'select * from public.vendor_my_offer()')).rows.length, 0);

  await publish(A, 'Menu du jour', 'null', 'null', '500');
  await as('authenticated', A, 'select public.vendor_offer_stop()');
  assert.equal((await as('anon', null, 'select * from public.active_offers()')).rows.length, 0);

  // 5 par 24 h : 3 déjà publiées + 2.
  await publish(A, 'Offre quatre', 'null', 'null', '2000');
  await publish(A, 'Offre cinq', 'null', 'null', '2000');
  await assert.rejects(publish(A, 'Une de trop'), /Trop d’offres/);
});

test('offres : la notification aux favoris dit l’avantage en francs ; pas pour le vendeur ni pour qui a coupé « Mes favoris »', async () => {
  const { db, as } = await database();
  const C = '00000000-0000-0000-0000-0000000000c0';
  await db.exec(`insert into auth.users (id) values ('${C}') on conflict do nothing`);
  await db.exec(`update public.spots set owner_id = '${A}', is_test = false, published = true where id = '${AWA}'`);
  await as('authenticated', A, "select public.register_push_token('ExponentPushToken[vendeurvendeurvendeur]', 'ios', '', true)");
  await as('authenticated', B, "select public.register_push_token('ExponentPushToken[clientclientclientcli]', 'ios', '', true)");
  await as('authenticated', C, "select public.register_push_token('ExponentPushToken[autreautreautreautre1]', 'ios', '', false)");
  for (const u of [B, C]) await db.exec(`insert into public.libraries (user_id, lists) values ('${u}', '[{"id":"p","name":"P","spotIds":["${AWA}"]}]')`);
  await as('authenticated', A, "select public.vendor_offer_publish('Braisé', '', null, null, 1000, 6)");
  await as('authenticated', A, "select public.vendor_offer_publish('Menu du soir', '', 5000, 4000, null, 6)");
  const out = (await db.query('select user_id, title, body from public.push_outbox order by id')).rows;
  assert.deepEqual(out.map((r) => [r.user_id, r.body]), [[B, 'Braisé : -1 000 F'], [B, 'Menu du soir : 5 000 F → 4 000 F']]);
  assert.match(out[0].title, /^Offre chez /);
});

test('code WhatsApp : table des codes illisible, sauf par la fonction « compte » ; interrupteur éteint par défaut', async () => {
  const { as } = await database();
  const sql = "insert into public.codes_otp (phone, empreinte, expire) values ('2250700000001', 'x', now() + interval '10 minutes') on conflict (phone) do update set essais = public.codes_otp.essais";
  for (const role of ['anon', 'authenticated']) {
    await denied(as(role, B, 'select * from public.codes_otp'));
    await denied(as(role, B, sql));
    await denied(as(role, B, 'delete from public.codes_otp'));
    await denied(as(role, B, "select enabled from public.server_flags where key = 'otp_inscription'"));
  }
  // La fonction « compte » (rôle service) lit, écrit et efface.
  await as('service_role', null, sql);
  assert.equal((await as('service_role', null, 'select count(*)::int as n from public.codes_otp')).rows[0].n, 1);
  await as('service_role', null, "update public.codes_otp set essais = 3, envois = 2 where phone = '2250700000001'");
  assert.deepEqual((await as('service_role', null, "select essais, envois from public.codes_otp where phone = '2250700000001'")).rows[0], { essais: 3, envois: 2 });
  await as('service_role', null, 'delete from public.codes_otp');
  // Éteint tant que personne ne l'a allumé (la migration ne l'allume jamais).
  const flag = await as('service_role', null, "select enabled from public.server_flags where key = 'otp_inscription'");
  assert.deepEqual(flag.rows, [{ enabled: false }]);
});
