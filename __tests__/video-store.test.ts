/** @jest-environment node */
import { videoStore } from '../src/lib/videoStore';

const client: any = { auth: { getSession: async () => ({ data: { session: { access_token: 'jeton' } } }) } };
const base = 'https://v.test';
let calls: { url: string; init: RequestInit }[];
beforeEach(() => {
  calls = [];
  global.fetch = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    if (url.endsWith('/sign')) return new Response(JSON.stringify({ urls: { 'u/a.mp4': 'https://v.test/v/u/a.mp4?e=1&s=2' } }), { status: 200 });
    if (url.endsWith('/list')) return new Response(JSON.stringify({ names: ['a.mp4'] }), { status: 200 });
    if (url.includes('/v/u/refus.mp4')) return new Response('{}', { status: 409 });
    return new Response('{}', { status: 200 });
  }) as unknown as typeof fetch;
});

describe('videoStore avec le Worker R2', () => {
  it('envoie avec le jeton de la session, au bon format', async () => {
    expect(await videoStore(client, base).upload('u/a.mp4', new ArrayBuffer(8), 'video/mp4')).toBeNull();
    expect(calls[0].url).toBe('https://v.test/v/u/a.mp4');
    expect(calls[0].init.method).toBe('PUT');
    expect((calls[0].init.headers as Record<string, string>).authorization).toBe('Bearer jeton');
    expect((calls[0].init.headers as Record<string, string>)['content-type']).toBe('video/mp4');
  });
  it('rend l’erreur quand le Worker refuse', async () => {
    expect(await videoStore(client, base).upload('u/refus.mp4', new ArrayBuffer(8), 'video/mp4')).toMatchObject({ status: 409 });
  });
  it('signe, liste et retire', async () => {
    const store = videoStore(client, base);
    expect((await store.sign(['u/a.mp4'])).get('u/a.mp4')).toContain('?e=1&s=2');
    expect(await store.list('u')).toEqual(['a.mp4']);
    expect(await store.remove(['u/a.mp4'])).toBeNull();
    expect(JSON.parse(String(calls.at(-1)!.init.body))).toEqual({ paths: ['u/a.mp4'] });
  });
  it('ne contacte rien quand il n’y a rien à faire', async () => {
    const store = videoStore(client, base);
    expect((await store.sign([])).size).toBe(0);
    expect(await store.remove([])).toBeNull();
    expect(calls).toHaveLength(0);
  });
});
