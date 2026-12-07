import { infobipClient } from '../supabase/functions/_shared/infobip';
import { newCode, smsSender } from '../supabase/functions/_shared/sms';
import { twilioClient } from '../supabase/functions/_shared/twilio';

const answer = (status: number) => {
  const calls: { url: string; init: RequestInit }[] = [];
  const request = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return { ok: status < 300, status, json: async () => ({}), text: async () => '{"code":21408}' } as Response;
  });
  return { calls, request: request as unknown as typeof fetch };
};

test('Twilio : bon compte, numéro sans « tel: », expéditeur ou service de messagerie', async () => {
  const { calls, request } = answer(201);
  expect(await twilioClient('AC1', 'tok', '+15550001111', request).send('tel:+2250700000001', 'Code 1')).toEqual({ ok: true });
  expect(calls[0].url).toBe('https://api.twilio.com/2010-04-01/Accounts/AC1/Messages.json');
  expect((calls[0].init.headers as Record<string, string>).Authorization).toBe(`Basic ${btoa('AC1:tok')}`);
  expect(Object.fromEntries(new URLSearchParams(calls[0].init.body as string))).toEqual({ To: '+2250700000001', Body: 'Code 1', From: '+15550001111' });
  await twilioClient('AC1', 'tok', 'MG123', request).send('tel:+2250700000001', 'Code 2');
  expect(new URLSearchParams(calls[1].init.body as string).get('MessagingServiceSid')).toBe('MG123');
});

test('Twilio : refus ou réglages manquants → message, sans exception', async () => {
  const { request } = answer(400);
  expect(await twilioClient('AC1', 'tok', '+1555', request).send('tel:+2250700000001', 'x')).toMatchObject({ ok: false, message: expect.stringContaining('400') });
  expect(await twilioClient('', '', '', request).send('tel:+2250700000001', 'x')).toEqual({ ok: false, message: 'Twilio n’est pas configuré.' });
});

test('fournisseur choisi par SMS_PROVIDER : Twilio par défaut, Orange sur demande', async () => {
  const twilio = answer(201);
  const twilioEnv = (n: string) => ({ TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 't', TWILIO_FROM: '+1555' })[n] ?? '';
  await smsSender(twilioEnv, twilio.request)('tel:+2250700000001', 'x');
  expect(twilio.calls[0].url).toContain('api.twilio.com');
  const orange = answer(201);
  const env = (n: string) => ({ SMS_PROVIDER: 'orange', ORANGE_AUTH: 'Basic a' })[n] ?? '';
  await smsSender(env, orange.request)('tel:+2250700000001', 'x');
  expect(orange.calls[0].url).toContain('api.orange.com');
});

test('code : toujours 6 chiffres', () => {
  expect(newCode(() => 42)).toBe('000042');
  expect(newCode(() => 4_294_967_295)).toBe('967295');
  expect(newCode()).toMatch(/^\d{6}$/);
});

const infobipAnswer = (status: number, body: unknown) => {
  const calls: { url: string; init: RequestInit }[] = [];
  const request = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return { ok: status < 300, status, json: async () => body } as Response;
  });
  return { calls, request: request as unknown as typeof fetch };
};

test('Infobip : adresse du compte, clé « App », numéro sans +, expéditeur facultatif', async () => {
  const { calls, request } = infobipAnswer(200, { messages: [{ status: { groupName: 'PENDING', name: 'PENDING_ACCEPTED' } }] });
  expect(await infobipClient('k1', 'https://abcd.api.infobip.com/', 'PorcHub', request).send('tel:+2250700000001', 'Code')).toEqual({ ok: true });
  expect(calls[0].url).toBe('https://abcd.api.infobip.com/sms/2/text/advanced');
  expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('App k1');
  expect(JSON.parse(calls[0].init.body as string)).toEqual({ messages: [{ destinations: [{ to: '2250700000001' }], from: 'PorcHub', text: 'Code' }] });
  await infobipClient('k1', '', '', request).send('tel:+2250700000001', 'Code');
  expect(calls[1].url).toBe('https://api.infobip.com/sms/2/text/advanced');
  expect(JSON.parse(calls[1].init.body as string).messages[0].from).toBeUndefined();
});

test('Infobip : numéro refusé ou clé fausse → message, sans exception', async () => {
  const rejected = infobipAnswer(200, { messages: [{ status: { groupName: 'REJECTED', name: 'REJECTED_DESTINATION', description: 'Destination not registered' } }] });
  expect(await infobipClient('k', '', '', rejected.request).send('tel:+2250700000001', 'x')).toMatchObject({ ok: false, message: expect.stringContaining('REJECTED_DESTINATION') });
  const wrong = infobipAnswer(401, { requestError: { serviceException: { messageId: 'UNAUTHORIZED' } } });
  expect(await infobipClient('faux', '', '', wrong.request).send('tel:+2250700000001', 'x')).toMatchObject({ ok: false, message: expect.stringContaining('401') });
  const env = (n: string) => ({ SMS_PROVIDER: 'infobip', INFOBIP_API_KEY: 'k' })[n] ?? '';
  const via = infobipAnswer(200, { messages: [{ status: { groupName: 'PENDING' } }] });
  expect(await smsSender(env, via.request)('tel:+2250700000001', 'x')).toEqual({ ok: true });
  expect(via.calls[0].url).toContain('infobip.com');
});
