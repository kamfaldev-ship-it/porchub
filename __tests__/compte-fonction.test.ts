/**
 * @jest-environment node
 *
 * Fonction « compte » (supabase/functions/compte/logique.ts) : création des comptes, code à 4 chiffres avec blocage,
 * récupération par l'équipe. La base est simulée en mémoire.
 */
import { codeTropSimple, Deps, empreinteRecup, Essais, prenomPropre, Recup, traiter } from '../supabase/functions/compte/logique';

const SECRET = 'a'.repeat(43);
const T0 = new Date('2026-12-05T20:00:00Z');

function base() {
  let horloge = T0;
  let n = 0;
  const comptes = new Map<string, { id: string; mot: string; prenom: string }>();
  const pins = new Map<string, { empreinte: string; sel: string }>();
  const essais = new Map<string, Essais>();
  const recups = new Map<string, Recup & { cree_par?: string }>();
  const roles = new Map<string, string>();
  const jetons = new Map<string, string>();
  const journal: string[] = [];
  const parId = (id: string) => [...comptes.entries()].find(([, c]) => c.id === id);
  const deps: Deps = {
    poivre: 'p'.repeat(32),
    maintenant: () => horloge,
    aleatoire: (k) => Uint8Array.from({ length: k }, () => (n = (n * 73 + 41) % 256)),
    compte: async (tel) => comptes.get(tel)?.id ?? null,
    creer: async (tel, mot, prenom) => {
      const id = `u${comptes.size + 1}`;
      comptes.set(tel, { id, mot, prenom });
      return id;
    },
    motDePasse: async (id, mot) => { parId(id)![1].mot = mot; },
    lirePin: async (id) => pins.get(id) ?? null,
    ecrirePin: async (id, empreinte, sel) => { pins.set(id, { empreinte, sel }); },
    lireEssais: async (tel) => essais.get(tel) ?? null,
    ecrireEssais: async (tel, e) => { essais.set(tel, e); },
    lireRecup: async (tel) => recups.get(tel) ?? null,
    ecrireRecup: async (tel, r) => { recups.set(tel, r); },
    essaiRecup: async (tel, k) => { recups.get(tel)!.essais = k; },
    effacerRecup: async (tel) => { recups.delete(tel); },
    utilisateur: async (jeton) => {
      const id = jetons.get(jeton);
      if (!id) return null;
      return { id, phone225: parId(id)?.[0] ?? null };
    },
    role: async (id) => roles.get(id) ?? null,
    telephone: async (id) => parId(id)?.[0] ?? null,
    journal: async (admin, action, cible) => { journal.push(`${admin} ${action} ${cible}`); },
  };
  const go = (action: string, corps: Record<string, unknown>, jeton: string | null = null) => traiter(action, corps, jeton, deps);
  const avancer = (minutes: number) => { horloge = new Date(horloge.getTime() + minutes * 6e4); };
  return { deps, go, avancer, comptes, pins, essais, recups, roles, jetons, journal };
}

test('règles : codes trop simples et prénoms', () => {
  for (const c of ['0000', '7777', '1234', '6789', '4321', '0123', '9876']) expect(codeTropSimple(c)).toBe(true);
  for (const c of ['4827', '1122', '1235', '2580', '1212']) expect(codeTropSimple(c)).toBe(false);
  expect(prenomPropre('  Aya   Koné ')).toBe('Aya Koné');
  expect(prenomPropre('   ')).toBeNull();
  expect(prenomPropre('x'.repeat(31))).toBeNull();
});

test('client : créé avec le secret du téléphone ; un numéro déjà pris est refusé (vendeur ou non)', async () => {
  const b = base();
  expect(await b.go('client_creer', { numero: '0700000001', prenom: 'Aya', secret: SECRET })).toEqual({ status: 200, body: { ok: true } });
  expect(b.comptes.get('2250700000001')).toMatchObject({ mot: SECRET, prenom: 'Aya' });
  expect((await b.go('client_creer', { numero: '0700000001', prenom: 'Zoé', secret: 'b'.repeat(43) })).body).toEqual({ ok: false, erreur: 'NUMERO_PRIS', vendeur: false });
  expect(b.comptes.get('2250700000001')!.mot).toBe(SECRET); // l'autre téléphone n'a rien pris
  await b.go('vendeur_creer', { numero: '0700000002', prenom: 'Awa', code: '4827' });
  expect((await b.go('client_creer', { numero: '0700000002', prenom: 'Awa', secret: SECRET })).body).toMatchObject({ erreur: 'NUMERO_PRIS', vendeur: true });
  for (const corps of [{ numero: '700000001', prenom: 'A', secret: SECRET }, { numero: '0700000003', prenom: '', secret: SECRET }, { numero: '0700000003', prenom: 'A', secret: 'court' }])
    expect((await b.go('client_creer', corps)).body.erreur).toBe('DONNEES');
});

test('vendeur : le code n’est jamais le mot de passe ; chaque connexion change le mot de passe', async () => {
  const b = base();
  expect((await b.go('vendeur_creer', { numero: '0700000002', prenom: 'Awa', code: '1234' })).body.erreur).toBe('CODE_SIMPLE');
  const cree = await b.go('vendeur_creer', { numero: '0700000002', prenom: 'Awa', code: '4827' });
  const mot1 = cree.body.mot as string;
  expect(mot1).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(b.comptes.get('2250700000002')!.mot).toBe(mot1);
  expect(JSON.stringify([...b.pins.values()])).not.toContain('4827');
  const co = await b.go('vendeur_connexion', { numero: '0700000002', code: '4827' });
  expect(co.status).toBe(200);
  expect(co.body.mot).not.toBe(mot1);
  expect(b.comptes.get('2250700000002')!.mot).toBe(co.body.mot);
  expect((await b.go('vendeur_connexion', { numero: '0700000009', code: '4827' })).body.erreur).toBe('NUMERO_INCONNU');
  await b.go('client_creer', { numero: '0700000001', prenom: 'Aya', secret: SECRET });
  expect((await b.go('vendeur_connexion', { numero: '0700000001', code: '4827' })).body.erreur).toBe('PAS_DE_CODE');
});

test('blocage : pause de 15 minutes après 5 erreurs, blocage après 10, remise à zéro après un bon code', async () => {
  const b = base();
  await b.go('vendeur_creer', { numero: '0700000002', prenom: 'Awa', code: '4827' });
  const faux = () => b.go('vendeur_connexion', { numero: '0700000002', code: '0001' });
  for (let i = 4; i >= 1; i--) expect((await faux()).body).toEqual({ ok: false, erreur: 'CODE_FAUX', restants: i });
  const pause = await faux();
  expect(pause.status).toBe(423);
  expect(pause.body).toMatchObject({ erreur: 'BLOQUE', definitif: false });
  // Même le bon code est refusé pendant la pause.
  expect((await b.go('vendeur_connexion', { numero: '0700000002', code: '4827' })).body.erreur).toBe('BLOQUE');
  b.avancer(16);
  for (let i = 0; i < 4; i++) await faux();
  b.avancer(1);
  expect((await faux()).body).toMatchObject({ erreur: 'BLOQUE', definitif: true });
  b.avancer(60 * 24 * 365);
  expect((await b.go('vendeur_connexion', { numero: '0700000002', code: '4827' })).body).toMatchObject({ erreur: 'BLOQUE', definitif: true });

  const c = base();
  await c.go('vendeur_creer', { numero: '0700000002', prenom: 'Awa', code: '4827' });
  await c.go('vendeur_connexion', { numero: '0700000002', code: '0001' });
  expect(c.essais.get('2250700000002')!.echecs).toBe(1);
  await c.go('vendeur_connexion', { numero: '0700000002', code: '4827' });
  expect(c.essais.get('2250700000002')).toEqual({ echecs: 0, bloque_jusqua: null });
});

test('code défini par la personne connectée (client qui ouvre un spot)', async () => {
  const b = base();
  await b.go('client_creer', { numero: '0700000001', prenom: 'Aya', secret: SECRET });
  expect((await b.go('definir_code', { code: '4827' })).status).toBe(401);
  b.jetons.set('jeton-aya', 'u1');
  expect((await b.go('definir_code', { code: '1111' }, 'jeton-aya')).body.erreur).toBe('CODE_SIMPLE');
  expect((await b.go('definir_code', { code: '4827' }, 'jeton-aya')).status).toBe(200);
  expect((await b.go('vendeur_connexion', { numero: '0700000001', code: '4827' })).status).toBe(200);
});

test('récupération : donnée par l’équipe, valable 24 h, 5 essais, à usage unique', async () => {
  const b = base();
  await b.go('client_creer', { numero: '0700000001', prenom: 'Aya', secret: SECRET });
  await b.go('vendeur_creer', { numero: '0700000009', prenom: 'Modo', code: '4827' });
  b.jetons.set('jeton-aya', 'u1');
  b.jetons.set('jeton-modo', 'u2');
  expect((await b.go('admin_recuperation', { utilisateur: 'u1' }, 'jeton-aya')).status).toBe(403);
  b.roles.set('u2', 'moderator');
  const donne = await b.go('admin_recuperation', { utilisateur: 'u1' }, 'jeton-modo');
  const code = donne.body.code as string;
  expect(code).toMatch(/^\d{6}$/);
  expect(b.journal).toEqual(['u2 code_recuperation u1']);
  expect(b.recups.get('2250700000001')!.empreinte).toBe(await empreinteRecup('2250700000001', code));

  // Nouveau téléphone : nouveau secret.
  const autre = 'c'.repeat(43);
  const faux = code === '000000' ? '000001' : '000000';
  expect((await b.go('recuperer', { numero: '0700000001', recup: faux, secret: autre })).body.erreur).toBe('RECUP_FAUX');
  expect(b.recups.get('2250700000001')!.essais).toBe(1);
  expect((await b.go('recuperer', { numero: '0700000001', recup: code, secret: autre })).status).toBe(200);
  expect(b.comptes.get('2250700000001')!.mot).toBe(autre);
  expect((await b.go('recuperer', { numero: '0700000001', recup: code, secret: autre })).body.erreur).toBe('RECUP_FAUX'); // usage unique

  // Un modérateur ne peut pas récupérer le compte d'un membre de l'équipe.
  b.roles.set('u1', 'reader');
  expect((await b.go('admin_recuperation', { utilisateur: 'u1' }, 'jeton-modo')).body.erreur).toBe('ADMIN_REFUSE');
});

test('récupération d’un vendeur : nouveau code obligatoire, déblocage, et expiration', async () => {
  const b = base();
  await b.go('vendeur_creer', { numero: '0700000002', prenom: 'Awa', code: '4827' });
  await b.go('vendeur_creer', { numero: '0700000009', prenom: 'Admin', code: '2580' });
  b.jetons.set('jeton-admin', 'u2');
  b.roles.set('u2', 'admin');
  for (let i = 0; i < 10; i++) await b.go('vendeur_connexion', { numero: '0700000002', code: '0001' });
  const { code } = (await b.go('admin_recuperation', { utilisateur: 'u1' }, 'jeton-admin')).body as { code: string };
  expect(b.essais.get('2250700000002')).toEqual({ echecs: 0, bloque_jusqua: null });
  expect((await b.go('recuperer', { numero: '0700000002', recup: code, secret: SECRET })).body.erreur).toBe('CODE_REQUIS');
  const ok = await b.go('recuperer', { numero: '0700000002', recup: code, code: '9182' });
  expect(ok.body.mot).toBe(b.comptes.get('2250700000002')!.mot);
  expect((await b.go('vendeur_connexion', { numero: '0700000002', code: '9182' })).status).toBe(200);

  const { code: second } = (await b.go('admin_recuperation', { utilisateur: 'u1' }, 'jeton-admin')).body as { code: string };
  b.avancer(24 * 60 + 1);
  expect((await b.go('recuperer', { numero: '0700000002', recup: second, code: '9182' })).body.erreur).toBe('RECUP_FAUX');

  // Cinq mauvais essais effacent le code.
  const { code: troisieme } = (await b.go('admin_recuperation', { utilisateur: 'u1' }, 'jeton-admin')).body as { code: string };
  const faux = troisieme === '000000' ? '000001' : '000000';
  for (let i = 0; i < 5; i++) await b.go('recuperer', { numero: '0700000002', recup: faux, code: '9182' });
  expect(b.recups.has('2250700000002')).toBe(false);
});
