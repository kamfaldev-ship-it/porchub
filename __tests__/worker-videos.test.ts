/** @jest-environment node */
import worker from '../workers/videos/index.js';

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const file = (uid: string, name = 'x1') => `${uid}/${name}.mp4`;

/** Faux R2 en mémoire. */
function bucket() {
  const files = new Map<string, { bytes: Uint8Array; type: string }>();
  return {
    files,
    head: async (k: string) => (files.has(k) ? { key: k } : null),
    list: async ({ prefix }: { prefix: string }) => ({ objects: [...files.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) }),
    put: async (k: string, body: ReadableStream | null, o: { httpMetadata: { contentType: string } }) => {
      const bytes = new Uint8Array(await new Response(body).arrayBuffer());
      files.set(k, { bytes, type: o.httpMetadata.contentType });
      return { size: bytes.length };
    },
    delete: async (k: string | string[]) => [k].flat().forEach((x) => files.delete(x)),
    get: async (k: string, o: { range?: Headers }) => {
      const f = files.get(k);
      if (!f) return null;
      const m = /bytes=(\d+)-(\d+)?/.exec(o.range?.get('range') ?? '');
      const base = { size: f.bytes.length, httpMetadata: { contentType: f.type }, httpEtag: '"e"' };
      if (!m) return { ...base, body: new Blob([f.bytes as BlobPart]).stream() };
      const offset = Number(m[1]);
      const end = m[2] ? Number(m[2]) : f.bytes.length - 1;
      return { ...base, range: { offset, length: end - offset + 1 }, body: new Blob([f.bytes.slice(offset, end + 1) as BlobPart]).stream() };
    },
  };
}

type Who = { id: string; team?: number; spot?: boolean; publicPaths?: string[] };
const users: Record<string, Who> = { tokA: { id: A, spot: true }, tokB: { id: B, spot: true }, tokTeam: { id: B, team: 2 }, tokRead: { id: B, team: 1 } };

beforeEach(() => {
  global.fetch = jest.fn(async (url: string, init: RequestInit) => {
    const token = String((init.headers as Record<string, string>).authorization).replace('Bearer ', '');
    const who = users[token];
    const path = new URL(url).pathname;
    if (path === '/auth/v1/user') return who ? new Response(JSON.stringify({ id: who.id }), { status: 200 }) : new Response('{}', { status: 401 });
    const body = JSON.parse(String(init.body ?? '{}'));
    const reply = (v: unknown) => new Response(JSON.stringify(v), { status: 200 });
    if (path.endsWith('/can_upload_video')) return reply(!!who?.spot && String(body.p_path).startsWith(who.id));
    if (path.endsWith('/video_equipe')) return reply(who?.team ?? 0);
    if (path.endsWith('/video_is_public')) return reply(body.p_path === file(A, 'publique'));
    return new Response('{}', { status: 404 });
  }) as unknown as typeof fetch;
});

const make = () => ({ BUCKET: bucket(), SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'sb_publishable_x', VIDEO_SIGNING_KEY: 'k'.repeat(40) });
const call = (env: ReturnType<typeof make>, method: string, path: string, opts: { token?: string; body?: unknown; type?: string; bytes?: number } = {}) => {
  const headers: Record<string, string> = {};
  if (opts.token) headers.authorization = `Bearer ${opts.token}`;
  let body: BodyInit | undefined;
  if (opts.bytes) { headers['content-type'] = opts.type ?? 'video/mp4'; headers['content-length'] = String(opts.bytes); body = new Uint8Array(Math.min(opts.bytes, 64)).fill(7); if (opts.bytes > 64) headers['content-length'] = String(opts.bytes); }
  else if (opts.body) { headers['content-type'] = 'application/json'; body = JSON.stringify(opts.body); }
  return worker.fetch(new Request(`https://v.test${path}`, { method, headers, body, ...(body instanceof Uint8Array ? { duplex: 'half' } : {}) } as RequestInit), env);
};
const put = (env: ReturnType<typeof make>, path: string, token = 'tokA', bytes = 64, type = 'video/mp4') => call(env, 'PUT', `/v/${path}`, { token, bytes, type });

describe('Worker des vidéos', () => {
  it('envoie dans son dossier, une seule fois', async () => {
    const env = make();
    expect((await put(env, file(A))).status).toBe(200);
    expect(env.BUCKET.files.has(file(A))).toBe(true);
    expect((await put(env, file(A))).status).toBe(409);
  });

  it('refuse le dossier d’un autre, sans session, un mauvais format ou un fichier trop lourd', async () => {
    const env = make();
    expect((await put(env, file(B), 'tokA')).status).toBe(403);
    expect((await put(env, file(A), 'inconnu')).status).toBe(403);
    expect((await put(env, file(A), 'tokA', 64, 'image/png')).status).toBe(415);
    expect((await put(env, file(A, 'gros'), 'tokA', 21 * 1024 * 1024)).status).toBe(413);
    expect((await put(env, `${A}/../x.mp4`)).status).toBe(403);
    expect(env.BUCKET.files.size).toBe(0);
  });

  it('plafonne le dossier à 10 fichiers', async () => {
    const env = make();
    for (let i = 0; i < 10; i++) expect((await put(env, file(A, `v${i}`))).status).toBe(200);
    expect((await put(env, file(A, 'v10'))).status).toBe(403);
  });

  it('ne donne une adresse de lecture qu’à qui y a droit', async () => {
    const env = make();
    await put(env, file(A, 'privee'));
    await put(env, file(A, 'publique'));
    const urls = async (token: string, paths: string[]) => ((await (await call(env, 'POST', '/sign', { token, body: { paths } })).json()) as { urls: Record<string, string> }).urls;
    const both = [file(A, 'privee'), file(A, 'publique')];
    expect(Object.keys(await urls('tokA', both))).toHaveLength(2); // le dépôt de A
    expect(Object.keys(await urls('tokB', both))).toEqual([file(A, 'publique')]); // seulement la publiée
    expect(Object.keys(await urls('tokRead', both))).toHaveLength(2); // l'équipe voit tout
    expect((await call(env, 'POST', '/sign', { body: { paths: both } })).status).toBe(401);
  });

  it('lit avec une adresse signée, par morceaux, et refuse une adresse modifiée ou périmée', async () => {
    const env = make();
    await put(env, file(A));
    const { urls } = (await (await call(env, 'POST', '/sign', { token: 'tokA', body: { paths: [file(A)] } })).json()) as { urls: Record<string, string> };
    const url = new URL(urls[file(A)]);
    const full = await call(env, 'GET', url.pathname + url.search);
    expect(full.status).toBe(200);
    expect(full.headers.get('content-type')).toBe('video/mp4');
    const part = await worker.fetch(new Request(url, { headers: { range: 'bytes=0-9' } }), env);
    expect(part.status).toBe(206);
    expect(part.headers.get('content-range')).toBe('bytes 0-9/64');
    const bad = new URL(url); bad.searchParams.set('s', '0'.repeat(64));
    expect((await call(env, 'GET', bad.pathname + bad.search)).status).toBe(403);
    expect((await call(env, 'GET', url.pathname)).status).toBe(403);
    const old = new URL(url); old.searchParams.set('e', '1000');
    expect((await call(env, 'GET', old.pathname + old.search)).status).toBe(403);
  });

  it('retire ses fichiers ; l’équipe à partir de modérateur ; jamais ceux d’un autre', async () => {
    const env = make();
    await put(env, file(A, 'un'));
    await put(env, file(A, 'deux'));
    await call(env, 'POST', '/delete', { token: 'tokB', body: { paths: [file(A, 'un')] } });
    expect(env.BUCKET.files.size).toBe(2);
    await call(env, 'POST', '/delete', { token: 'tokRead', body: { paths: [file(A, 'un')] } });
    expect(env.BUCKET.files.size).toBe(2);
    await call(env, 'POST', '/delete', { token: 'tokA', body: { paths: [file(A, 'un')] } });
    expect(env.BUCKET.files.size).toBe(1);
    await call(env, 'POST', '/delete', { token: 'tokTeam', body: { paths: [file(A, 'deux')] } });
    expect(env.BUCKET.files.size).toBe(0);
  });

  it('liste un dossier : le sien, ou l’équipe', async () => {
    const env = make();
    await put(env, file(A, 'un'));
    const names = async (token: string) => call(env, 'POST', '/list', { token, body: { prefix: A } });
    expect(await (await names('tokA')).json()).toEqual({ names: ['un.mp4'] });
    expect((await names('tokB')).status).toBe(403);
    expect((await names('tokRead')).status).toBe(200);
  });
});
