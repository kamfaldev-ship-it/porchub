import { basicHeader, orangeClient, recipient, SENDER, smsText } from '../supabase/functions/_shared/orange';

/** Faux Orange : répond dans l'ordre aux appels et garde ce qu'on lui a envoyé. */
const fakeOrange = (...answers: { status: number; body?: unknown }[]) => {
  const calls: { url: string; init: RequestInit }[] = [];
  const request = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const a = answers.shift() ?? { status: 500 };
    return { ok: a.status < 300, status: a.status, json: async () => a.body, text: async () => JSON.stringify(a.body ?? '') } as Response;
  });
  return { calls, request: request as unknown as typeof fetch };
};
const token = (value = 't1') => ({ status: 200, body: { token_type: 'Bearer', access_token: value, expires_in: '3600' } });

test('numéros : seulement la Côte d’Ivoire, au format tel:+225…', () => {
  expect(recipient('+2250700000001')).toBe('tel:+2250700000001');
  expect(recipient('2250500000002')).toBe('tel:+2250500000002');
  for (const other of [undefined, '', '+33612345678', '225700000001']) expect(recipient(other)).toBeNull();
});

test('SMS : court, avec le code, et l’en-tête Basic', () => {
  const text = smsText('123456');
  expect(text).toContain('123456');
  expect(text.length).toBeLessThanOrEqual(160);
  expect(basicHeader('abc')).toBe('Basic abc');
  expect(basicHeader(' Basic abc ')).toBe('Basic abc');
});

test('envoi : jeton puis SMS au bon format ; le jeton sert pour l’envoi suivant', async () => {
  const { calls, request } = fakeOrange(token(), { status: 201 }, { status: 201 }, { status: 201 });
  const orange = orangeClient('Basic secret', request);
  expect(await orange.send('tel:+2250700000001', 'Code 1', 'PorcHub')).toEqual({ ok: true });
  expect(await orange.send('tel:+2250500000002', 'Code 2')).toEqual({ ok: true });
  expect(await orange.send('tel:+2250500000003', 'Code 3', '')).toEqual({ ok: true });
  expect(calls.map((c) => c.url)).toEqual([
    'https://api.orange.com/oauth/v3/token',
    'https://api.orange.com/smsmessaging/v1/outbound/tel%3A%2B2250000/requests',
    'https://api.orange.com/smsmessaging/v1/outbound/tel%3A%2B2250000/requests',
    'https://api.orange.com/smsmessaging/v1/outbound/tel%3A%2B2250000/requests',
  ]);
  expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Basic secret');
  expect(calls[0].init.body).toBe('grant_type=client_credentials');
  expect((calls[1].init.headers as Record<string, string>).Authorization).toBe('Bearer t1');
  expect(JSON.parse(calls[1].init.body as string)).toEqual({
    outboundSMSMessageRequest: { address: 'tel:+2250700000001', senderAddress: SENDER, senderName: 'PorcHub', outboundSMSTextMessage: { message: 'Code 1' } },
  });
  expect(JSON.parse(calls[2].init.body as string).outboundSMSMessageRequest.senderName).toBe('PORCHUB');
  expect(JSON.parse(calls[3].init.body as string).outboundSMSMessageRequest.senderName).toBeUndefined();
});

test('jeton expiré : on en redemande un et on renvoie une seule fois', async () => {
  const { calls, request } = fakeOrange(token('vieux'), { status: 401 }, token('neuf'), { status: 201 });
  expect(await orangeClient('Basic x', request).send('tel:+2250700000001', 'Code')).toEqual({ ok: true });
  expect((calls[3].init.headers as Record<string, string>).Authorization).toBe('Bearer neuf');
});

test('refus d’Orange (plus de crédit, identifiants faux) : un message, pas d’exception', async () => {
  const empty = fakeOrange(token(), { status: 403, body: { requestError: { policyException: { messageId: 'POL0001' } } } });
  expect(await orangeClient('Basic x', empty.request).send('tel:+2250700000001', 'Code')).toMatchObject({ ok: false, message: expect.stringContaining('403') });
  const wrong = fakeOrange({ status: 401 });
  expect(await orangeClient('Basic faux', wrong.request).send('tel:+2250700000001', 'Code')).toMatchObject({ ok: false, message: expect.stringContaining('identifiants') });
});
