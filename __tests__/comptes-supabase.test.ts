import { errorMessage, fromInternational, refusal, supabaseBackend, toInternational } from '@/auth/backend';
import { isSecretKey, parseConfig } from '@/lib/config';

const jwt = (role: string) => `x.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.y`;

test('réglages : absents, corrects, incomplets', () => {
  expect(parseConfig()).toBeNull();
  expect(parseConfig('', '  ')).toBeNull();
  expect(parseConfig(' https://abc.supabase.co/ ', 'sb_publishable_x')).toEqual({ url: 'https://abc.supabase.co', key: 'sb_publishable_x' });
  expect(parseConfig('https://abc.supabase.co', jwt('anon'))).toBeTruthy();
  for (const [url, key] of [['https://abc.supabase.co', ''], ['', 'sb_publishable_x'], ['abc.supabase.co', 'k'], ['https://supabase.com/dashboard/project/abc', 'k']])
    expect(() => parseConfig(url, key)).toThrow(/incomplets/);
});

test('réglages : une clé secrète est refusée', () => {
  for (const key of ['sb_secret_abc', jwt('service_role')]) {
    expect(isSecretKey(key)).toBe(true);
    expect(() => parseConfig('https://abc.supabase.co', key)).toThrow(/SECRÈTE/);
  }
});

test('numéros ivoiriens : le 0 initial est conservé dans les deux sens', () => {
  expect(toInternational('0700000001')).toBe('+2250700000001');
  expect(fromInternational('2250700000001')).toBe('0700000001');
  expect(fromInternational('+2250700000001')).toBe('0700000001');
  for (const other of [undefined, '', '33612345678', '225700000001']) expect(fromInternational(other)).toBeNull();
});

test('erreurs : toujours un message en français, sans détail technique', () => {
  expect(errorMessage({ status: 429 })).toMatch(/Trop d’essais/);
  expect(errorMessage({ name: 'AuthRetryableFetchError' })).toMatch(/connexion/);
  expect(errorMessage({ name: 'FunctionsFetchError' })).toMatch(/connexion/);
  expect(errorMessage({ message: 'TypeError: Network request failed' })).toMatch(/connexion/);
  expect(errorMessage({ code: 'inconnu', message: 'stack trace' })).toBe('Ça n’a pas marché. Réessaie dans un instant.');
  expect(refusal('CODE_FAUX', { restants: 3 })).toEqual({ ok: false, message: 'Code incorrect. Encore 3 essais.' });
  expect(refusal('CODE_FAUX', { restants: 1 })).toMatchObject({ message: expect.stringMatching(/1 essai avant une pause/) });
  expect(refusal('BLOQUE', { definitif: true })).toMatchObject({ raison: 'bloque', message: expect.stringMatching(/bloqué/) });
  expect(refusal('CODE_REQUIS')).toMatchObject({ raison: 'code-requis' });
  expect(refusal('ERREUR_INCONNUE')).toEqual({ ok: false, message: 'Ça n’a pas marché. Réessaie dans un instant.', raison: undefined });
});

const fake = (auth: object, extra: object = {}) => supabaseBackend({ auth, ...extra } as never);
/** Réponse refusée de la fonction, comme supabase-js la rend (FunctionsHttpError avec la réponse). */
const refused = (body: object, status = 400) => ({ data: null, error: { name: 'FunctionsHttpError', context: new Response(JSON.stringify({ ok: false, ...body }), { status }) } });
const session = { data: { session: { user: { id: 'a' } } }, error: null };
const bad = { data: { session: null }, error: { code: 'invalid_credentials', status: 400 } };
const profiles = () => ({ update: () => ({ eq: () => ({ select: async () => ({ data: [{ id: 'a' }], error: null }) }) }) });

test('client : même téléphone → reconnecté sans appel à la fonction', async () => {
  const signInWithPassword = jest.fn(async () => session);
  const invoke = jest.fn();
  const backend = fake({ signInWithPassword, getSession: async () => session }, { functions: { invoke }, from: profiles });
  expect(await backend.client('0700000001', 'Aya')).toEqual({ ok: true });
  expect(signInWithPassword).toHaveBeenCalledWith({ phone: '+2250700000001', password: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/) });
  expect(invoke).not.toHaveBeenCalled();
});

test('client : nouveau numéro → compte créé avec le secret du téléphone, puis connecté', async () => {
  const signInWithPassword = jest.fn().mockResolvedValueOnce(bad).mockResolvedValueOnce(session);
  const invoke = jest.fn(async () => ({ data: { ok: true }, error: null }));
  const backend = fake({ signInWithPassword }, { functions: { invoke } });
  expect(await backend.client('0700000001', 'Aya')).toEqual({ ok: true });
  const body = (invoke.mock.calls[0] as unknown[])[1] as { body: { action: string; numero: string; prenom: string; secret: string } };
  expect(body.body).toMatchObject({ action: 'client_creer', numero: '0700000001', prenom: 'Aya' });
  expect(signInWithPassword).toHaveBeenLastCalledWith({ phone: '+2250700000001', password: body.body.secret });
});

test('client : numéro déjà pris → vendeur ou autre téléphone', async () => {
  const signInWithPassword = jest.fn(async () => bad);
  const vendor = fake({ signInWithPassword }, { functions: { invoke: async () => refused({ erreur: 'NUMERO_PRIS', vendeur: true }, 409) } });
  expect(await vendor.client('0700000001', 'Aya')).toMatchObject({ ok: false, raison: 'vendeur' });
  const other = fake({ signInWithPassword }, { functions: { invoke: async () => refused({ erreur: 'NUMERO_PRIS', vendeur: false }, 409) } });
  expect(await other.client('0700000001', 'Aya')).toMatchObject({ ok: false, raison: 'autre-telephone' });
});

test('vendeur : le code à 4 chiffres ne sert jamais de mot de passe', async () => {
  const signInWithPassword = jest.fn(async () => session);
  const invoke = jest.fn(async () => ({ data: { ok: true, mot: 'mot-aleatoire-rendu-par-la-fonction' }, error: null }));
  const backend = fake({ signInWithPassword }, { functions: { invoke } });
  expect(await backend.vendeurConnexion('0700000002', '4827')).toEqual({ ok: true });
  expect(invoke).toHaveBeenCalledWith('compte', { body: { action: 'vendeur_connexion', numero: '0700000002', code: '4827' } });
  expect(signInWithPassword).toHaveBeenCalledWith({ phone: '+2250700000002', password: 'mot-aleatoire-rendu-par-la-fonction' });
  const wrong = fake({ signInWithPassword }, { functions: { invoke: async () => refused({ erreur: 'CODE_FAUX', restants: 2 }, 401) } });
  expect(await wrong.vendeurConnexion('0700000002', '0001')).toEqual({ ok: false, message: 'Code incorrect. Encore 2 essais.', raison: undefined });
});

test('une panne qui lève une exception devient un message', async () => {
  const backend = fake({ signInWithPassword: async () => { throw new TypeError('fetch failed'); } });
  expect(await backend.client('0700000001', 'Aya')).toMatchObject({ ok: false, message: expect.stringMatching(/Pas de réponse/) });
});

test('suppression refusée : on reste connecté', async () => {
  const signOut = jest.fn(async () => ({}));
  const backend = fake({ signOut }, { rpc: async () => ({ error: { code: '42501' } }) });
  expect((await backend.deleteAccount()).ok).toBe(false);
  expect(signOut).not.toHaveBeenCalled();
});

test('prénom : une écriture qui ne touche aucune ligne est un échec', async () => {
  const from = () => ({ update: () => ({ eq: () => ({ select: async () => ({ data: [], error: null }) }) }) });
  const backend = fake({ getSession: async () => ({ data: { session: { user: { id: 'a' } } } }) }, { from });
  expect((await backend.saveName('Aya')).ok).toBe(false);
});
