import { API, e164, verifywayClient } from '../supabase/functions/_shared/verifyway';

/** Faux VerifyWay : répond dans l'ordre aux appels et garde ce qu'on lui a envoyé. */
const fakeVerifyway = (...answers: { status: number; body?: unknown; texte?: string }[]) => {
  const calls: { url: string; init: RequestInit }[] = [];
  const request = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const a = answers.shift() ?? { status: 500 };
    return { ok: a.status < 300, status: a.status, text: async () => a.texte ?? JSON.stringify(a.body ?? '') } as Response;
  });
  return { calls, request: request as unknown as typeof fetch };
};

test('numéros : seulement la Côte d’Ivoire, au format +225…', () => {
  expect(e164('2250767568549')).toBe('+2250767568549');
  expect(e164('+2250103988273')).toBe('+2250103988273');
  for (const other of [undefined, '', '33612345678', '225767568549', '2250767']) expect(e164(other)).toBeNull();
});

test('envoi : le bon corps WhatsApp, la clé en Bearer, le français et pas de repli', async () => {
  const { calls, request } = fakeVerifyway({ status: 200, body: { status: 'success', message_id: 'm1', recipient: '+2250767568549', code: '123456' } });
  expect(await verifywayClient('vw_live_secret', request).send('2250767568549', '123456', 'cle-1')).toEqual({ ok: true });
  expect(calls[0].url).toBe(API);
  const headers = calls[0].init.headers as Record<string, string>;
  expect(headers.Authorization).toBe('Bearer vw_live_secret');
  expect(headers['Idempotency-Key']).toBe('cle-1');
  expect(JSON.parse(calls[0].init.body as string)).toEqual({ recipient: '+2250767568549', type: 'otp', code: '123456', channel: 'whatsapp', fallback: 'no', lang: 'fr' });
});

test('refus : attendre 30 s, solde épuisé, trop de demandes, autre erreur — jamais le code ni la clé dans le message', async () => {
  const run = async (answer: { status: number; body?: unknown; texte?: string }) => {
    const { request } = fakeVerifyway(answer);
    return verifywayClient('vw_live_secret', request).send('2250767568549', '123456');
  };
  expect(await run({ status: 400, body: { status: 'error', message: 'Only 1 OTP allowed in 30 seconds' } })).toMatchObject({ ok: false, raison: 'attendre' });
  expect(await run({ status: 400, body: { status: 'error', message: 'No Balance, Please topup' } })).toMatchObject({ ok: false, raison: 'solde' });
  expect(await run({ status: 429, body: { message: 'Too many requests' } })).toMatchObject({ ok: false, raison: 'limite' });
  const autre = await run({ status: 403, texte: 'Forbidden' });
  expect(autre).toMatchObject({ ok: false, raison: 'echec', message: expect.stringContaining('403') });
  // 200 mais pas « success » : pas accepté.
  expect(await run({ status: 200, body: { status: 'error' } })).toMatchObject({ ok: false, raison: 'echec' });
  for (const r of [autre]) expect(JSON.stringify(r)).not.toMatch(/vw_live|123456/);
});

test('sans clé, numéro étranger ou réseau coupé : échec propre, sans exception', async () => {
  const { request, calls } = fakeVerifyway();
  expect(await verifywayClient('', request).send('2250767568549', '123456')).toMatchObject({ ok: false, raison: 'echec' });
  expect(await verifywayClient('k', request).send('33612345678', '123456')).toMatchObject({ ok: false, raison: 'echec' });
  expect(calls).toHaveLength(0);
  const down = (async () => { throw new Error('boom'); }) as unknown as typeof fetch;
  expect(await verifywayClient('k', down).send('2250767568549', '123456')).toMatchObject({ ok: false, raison: 'echec', message: expect.stringContaining('injoignable') });
});
