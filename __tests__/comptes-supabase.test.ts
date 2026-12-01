import { errorMessage, fromInternational, supabaseBackend, toInternational } from '@/auth/backend';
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
  expect(errorMessage({ code: 'invalid_credentials' })).toBe('Numéro ou mot de passe incorrect.');
  expect(errorMessage({ code: 'user_already_exists' })).toMatch(/existe déjà/);
  expect(errorMessage({ status: 429 })).toMatch(/Trop d’essais/);
  expect(errorMessage({ name: 'AuthRetryableFetchError' })).toMatch(/connexion/);
  expect(errorMessage({ message: 'TypeError: Network request failed' })).toMatch(/connexion/);
  expect(errorMessage({ code: 'inconnu', message: 'stack trace' })).toBe('Ça n’a pas marché. Réessaie dans un instant.');
});

const fake = (auth: object, extra: object = {}) => supabaseBackend({ auth, ...extra } as never);

test('inscription sans session : on signale que la confirmation par SMS est encore active', async () => {
  const backend = fake({ signUp: async () => ({ data: { session: null }, error: null }) });
  expect(await backend.signUp('0700000001', 'motdepasse1')).toEqual({ ok: false, message: 'La confirmation par SMS est encore activée dans Supabase.' });
});

test('une panne qui lève une exception devient un message', async () => {
  const backend = fake({ signInWithPassword: async () => { throw new TypeError('fetch failed'); } });
  expect(await backend.signIn('0700000001', 'x')).toMatchObject({ ok: false, message: expect.stringMatching(/Pas de réponse/) });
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
