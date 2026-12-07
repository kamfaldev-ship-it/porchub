/**
 * PorcHub · Worker des vidéos (Cloudflare R2).
 *
 * Le bucket est privé : tout passe par ici. On reconnaît la personne avec sa session Supabase
 * (le jeton de l'app, jamais une clé secrète) et on applique les mêmes règles que l'ancien stockage Supabase.
 *
 *   PUT    /v/<uid>/<nom>.mp4|mov   envoyer sa vidéo (20 Mo, 10 fichiers au plus par dossier)
 *   POST   /sign   { paths }        adresses de lecture valables 2 h (vidéos publiées, les siennes, ou équipe)
 *   POST   /delete { paths }        retirer ses fichiers (équipe : n'importe lesquels, à partir de modérateur)
 *   POST   /list   { prefix }       lister un dossier (le sien, ou équipe)
 *   GET    /v/<chemin>?e=&s=        lire un fichier avec une adresse signée (accepte les Range)
 *
 * Réglages : BUCKET (R2), SUPABASE_URL et SUPABASE_KEY (clé publiable) dans wrangler.jsonc, secret VIDEO_SIGNING_KEY.
 */
const MAX_BYTES = 20 * 1024 * 1024;
const MAX_FILES = 10;
const TTL = 7200;
const TYPES = { mp4: 'video/mp4', mov: 'video/quicktime' };
const UID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const PATH = new RegExp(`^(${UID})/[a-z0-9-]{1,60}\\.(mp4|mov)$`);

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type, range, apikey',
  'access-control-allow-methods': 'GET, PUT, POST, OPTIONS',
  'access-control-expose-headers': 'content-range, accept-ranges, content-length',
};
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } });

const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function signature(env, path, expires) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.VIDEO_SIGNING_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${path}.${expires}`)));
}
const same = (a, b) => a.length === b.length && [...a].reduce((diff, c, i) => diff | (c.charCodeAt(0) ^ b.charCodeAt(i)), 0) === 0;

const rest = (env, token, path, init = {}) =>
  fetch(`${env.SUPABASE_URL}${path}`, { ...init, headers: { apikey: env.SUPABASE_KEY, authorization: `Bearer ${token}`, 'content-type': 'application/json', ...init.headers } });

async function whoami(env, token) {
  if (!token) return null;
  const r = await rest(env, token, '/auth/v1/user');
  if (!r.ok) return null;
  const user = await r.json().catch(() => null);
  return typeof user?.id === 'string' ? user.id : null;
}
const rpc = async (env, token, name, args) => {
  const r = await rest(env, token, `/rest/v1/rpc/${name}`, { method: 'POST', body: JSON.stringify(args ?? {}) });
  return r.ok ? r.json().catch(() => null) : null;
};
/** 0 : pas de l'équipe ; 1 lecteur ; 2 modérateur ; 3 admin. */
const teamLevel = async (env, token) => Number(await rpc(env, token, 'video_equipe')) || 0;

const bearer = (request) => (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
const paths = (body) => (Array.isArray(body?.paths) ? body.paths.filter((p) => typeof p === 'string' && PATH.test(p)).slice(0, 50) : []);

async function upload(request, env, path) {
  const token = bearer(request);
  const uid = await whoami(env, token);
  const m = PATH.exec(path);
  if (!uid || !m || m[1] !== uid) return json(403, { erreur: 'INTERDIT' });
  const type = TYPES[m[2]];
  if ((request.headers.get('content-type') ?? '').split(';')[0] !== type) return json(415, { erreur: 'FORMAT' });
  const size = Number(request.headers.get('content-length'));
  if (!Number.isFinite(size) || size <= 0) return json(411, { erreur: 'TAILLE' });
  if (size > MAX_BYTES) return json(413, { erreur: 'TROP_LOURD' });
  // Mêmes règles que la base : un spot, un nom libre, pas de vidéo enregistrée sous ce nom.
  if ((await rpc(env, token, 'can_upload_video', { p_path: path })) !== true) return json(403, { erreur: 'INTERDIT' });
  if (await env.BUCKET.head(path)) return json(409, { erreur: 'EXISTE' });
  const folder = await env.BUCKET.list({ prefix: `${uid}/`, limit: MAX_FILES + 1 });
  if (folder.objects.length >= MAX_FILES) return json(403, { erreur: 'TROP_DE_FICHIERS' });
  const stored = await env.BUCKET.put(path, request.body, { httpMetadata: { contentType: type } });
  if (stored.size > MAX_BYTES) {
    await env.BUCKET.delete(path);
    return json(413, { erreur: 'TROP_LOURD' });
  }
  return json(200, { ok: true, size: stored.size });
}

async function sign(request, env) {
  const token = bearer(request);
  const uid = await whoami(env, token);
  if (!uid) return json(401, { erreur: 'CONNEXION' });
  const wanted = paths(await request.json().catch(() => null));
  const team = wanted.some((p) => !p.startsWith(`${uid}/`)) ? await teamLevel(env, token) : 0;
  const expires = Math.floor(Date.now() / 1000) + TTL;
  const base = new URL(request.url).origin;
  const urls = {};
  for (const path of wanted) {
    const allowed = path.startsWith(`${uid}/`) || team > 0 || (await rpc(env, token, 'video_is_public', { p_path: path })) === true;
    if (!allowed || !(await env.BUCKET.head(path))) continue;
    urls[path] = `${base}/v/${path}?e=${expires}&s=${await signature(env, path, expires)}`;
  }
  return json(200, { urls });
}

async function remove(request, env) {
  const token = bearer(request);
  const uid = await whoami(env, token);
  if (!uid) return json(401, { erreur: 'CONNEXION' });
  const wanted = paths(await request.json().catch(() => null));
  const team = wanted.some((p) => !p.startsWith(`${uid}/`)) ? await teamLevel(env, token) : 0;
  const mine = wanted.filter((p) => p.startsWith(`${uid}/`) || team >= 2);
  if (mine.length) await env.BUCKET.delete(mine);
  return json(200, { ok: true, removed: mine.length });
}

async function list(request, env) {
  const token = bearer(request);
  const uid = await whoami(env, token);
  if (!uid) return json(401, { erreur: 'CONNEXION' });
  const body = await request.json().catch(() => null);
  const prefix = typeof body?.prefix === 'string' && new RegExp(`^${UID}$`).test(body.prefix) ? body.prefix : '';
  if (!prefix || (prefix !== uid && (await teamLevel(env, token)) < 1)) return json(403, { erreur: 'INTERDIT' });
  const found = await env.BUCKET.list({ prefix: `${prefix}/`, limit: 100 });
  return json(200, { names: found.objects.map((o) => o.key.slice(prefix.length + 1)) });
}

async function read(request, env, url, path) {
  const expires = Number(url.searchParams.get('e'));
  const given = url.searchParams.get('s') ?? '';
  if (!PATH.test(path) || !Number.isFinite(expires) || expires < Date.now() / 1000 || !same(given, await signature(env, path, expires))) {
    return json(403, { erreur: 'ADRESSE' });
  }
  const object = await env.BUCKET.get(path, { range: request.headers, onlyIf: request.headers });
  if (!object) return json(404, { erreur: 'ABSENT' });
  const headers = new Headers({ ...CORS, 'accept-ranges': 'bytes', 'cache-control': 'private, max-age=3600', 'content-type': object.httpMetadata?.contentType ?? 'video/mp4', etag: object.httpEtag });
  if (!('body' in object)) return new Response(null, { status: 304, headers });
  let status = 200;
  if (object.range && request.headers.has('range')) {
    const { offset = 0, length = object.size - offset } = object.range;
    headers.set('content-range', `bytes ${offset}-${offset + length - 1}/${object.size}`);
    headers.set('content-length', String(length));
    status = 206;
  } else {
    headers.set('content-length', String(object.size));
  }
  return new Response(request.method === 'HEAD' ? null : object.body, { status, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const file = url.pathname.startsWith('/v/') ? decodeURIComponent(url.pathname.slice(3)) : null;
    if (file && request.method === 'PUT') return upload(request, env, file);
    if (file && (request.method === 'GET' || request.method === 'HEAD')) return read(request, env, url, file);
    if (request.method === 'POST' && url.pathname === '/sign') return sign(request, env);
    if (request.method === 'POST' && url.pathname === '/delete') return remove(request, env);
    if (request.method === 'POST' && url.pathname === '/list') return list(request, env);
    return json(404, { erreur: 'INTROUVABLE' });
  },
};
