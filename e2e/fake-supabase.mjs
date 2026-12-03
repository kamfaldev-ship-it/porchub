/** Faux serveur Supabase pour le robot : comptes en mémoire, mêmes adresses que les vrais services. */
import { createServer } from 'node:http';
import { SPOTS } from '../src/data/spots.ts';
import { ADMIN_DEFAULTS, adminRoute } from './fake-admin.mjs';

export const FAKE_PORT = 54999;
export const FAKE_ENV = { EXPO_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${FAKE_PORT}`, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_robot' };

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

export function fakeSupabase() {
  const users = new Map(); // numéro → { id, phone, password, name }
  let nextId = 1;
  // Données partagées entre les « téléphones » du robot.
  const db = { reviews: [], blocks: [], libraries: new Map(), reports: [], vendorSpots: [], events: [], videos: [], files: new Map(), admins: new Map(), adminLog: [], settings: ADMIN_DEFAULTS(), notices: [], suspended: new Map(), broken: new Set(), slow: new Set() };
  const now = () => '2026-11-26T19:00:00Z';
  const uuid = () => `00000000-0000-4000-8000-${String(nextId++).padStart(12, '0')}`;
  const noted = (id) => {
    const stars = db.reviews.filter((r) => r.spot_id === id).map((r) => r.stars);
    return { reviews: stars.length, rating: stars.length ? Math.round((stars.reduce((a, b) => a + b, 0) / stars.length) * 10) / 10 : 0 };
  };
  const spotRow = (s) => {
    const notes = db.reviews.filter((r) => r.spot_id === s.id).map((r) => r.stars);
    const count = s.reviews + notes.length;
    return {
      id: s.id, name: s.name, type: s.type, commune: s.commune, address: s.address, latitude: s.latitude, longitude: s.longitude,
      rating: Math.round(((s.rating * s.reviews + notes.reduce((a, b) => a + b, 0)) / count) * 10) / 10, reviews: count,
      price_min: s.priceMin, price_max: s.priceMax, dishes: s.dishes, menu: null, hours: s.hours, delivery: s.delivery, takeaway: s.takeaway,
      equipments: s.equipments, top_rated: s.topRated, phone: null, is_test: true,
    };
  };
  const exp = Math.floor(Date.parse('2027-01-01T00:00:00Z') / 1000);
  const publicUser = (u) => ({ id: u.id, aud: 'authenticated', role: 'authenticated', phone: u.phone, app_metadata: { provider: 'phone' }, user_metadata: {}, created_at: '2026-11-26T19:00:00Z' });
  const session = (u) => ({
    access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: u.id, role: 'authenticated', exp })}.signature`,
    token_type: 'bearer', expires_in: 3600 * 24 * 30, expires_at: exp, refresh_token: `r-${u.id}`, user: publicUser(u),
  });
  const caller = (req) => {
    // Requêtes sans jeton (clé publique seule).
    try {
      const { sub } = JSON.parse(Buffer.from(req.headers.authorization.split('.')[1], 'base64url'));
      return [...users.values()].find((u) => u.id === sub);
    } catch {
      return undefined;
    }
  };

  const server = createServer(async (req, res) => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS' };
    const send = async (status, body, delay = 0) => {
      if (delay) await new Promise((r) => setTimeout(r, delay));
      res.writeHead(status, { ...headers, 'content-type': 'application/json' });
      res.end(body === undefined ? '' : JSON.stringify(body));
    };
    const refuse = (status, code) => send(status, { code, error_code: code, msg: code, message: code });
    if (req.method === 'OPTIONS') return send(204);
    const url = new URL(req.url, 'http://x');
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const bytes = Buffer.concat(chunks);
    /* ---------- Stockage : les droits réels sont vérifiés sur le moteur SQL (supabase/tests). ---------- */
    const signedPath = '/storage/v1/object/sign/videos/';
    if (url.pathname.startsWith(signedPath) && req.method === 'GET') {
      const found = db.files.get(url.pathname.slice(signedPath.length));
      if (!found) return send(404, { message: 'absent' });
      res.writeHead(200, { ...headers, 'content-type': found.type, 'content-length': found.bytes.length });
      return res.end(found.bytes);
    }
    const uploadPath = '/storage/v1/object/videos/';
    if (url.pathname.startsWith(uploadPath) && req.method === 'POST') {
      const path = url.pathname.slice(uploadPath.length);
      db.files.set(path, { bytes, type: req.headers['content-type'] });
      return send(200, { Key: `videos/${path}`, Id: path });
    }
    const raw = bytes.toString();
    const body = raw ? JSON.parse(raw) : {};
    if (url.pathname === '/storage/v1/object/sign/videos') return send(200, body.paths.map((path) => (db.files.has(path) ? { path, signedURL: `/object/sign/videos/${path}?token=robot`, error: null } : { path, signedURL: null, error: 'absent' })));
    if (url.pathname === '/storage/v1/object/list/videos') return send(200, [...db.files.keys()].filter((k) => k.startsWith(`${body.prefix}/`)).map((k) => ({ name: k.slice(body.prefix.length + 1) })));
    if (url.pathname === '/storage/v1/object/videos' && req.method === 'DELETE') { body.prefixes.forEach((k) => db.files.delete(k)); return send(200, []); }
    const phone = body.phone?.replace('+', '');

    if (url.pathname === '/auth/v1/signup') {
      if (users.has(phone)) return refuse(422, 'user_already_exists');
      const user = { id: `00000000-0000-0000-0000-${String(nextId++).padStart(12, '0')}`, phone, password: body.password, name: '', created_at: now(), last_sign_in_at: now() };
      users.set(phone, user);
      return send(200, session(user));
    }
    if (url.pathname === '/auth/v1/token') {
      const user = body.refresh_token ? [...users.values()].find((u) => `r-${u.id}` === body.refresh_token) : users.get(phone);
      if (!user || (!body.refresh_token && user.password !== body.password)) return refuse(400, 'invalid_credentials');
      return send(200, session(user));
    }
    if (url.pathname === '/auth/v1/logout') return send(204);
    const me = caller(req);
    const eq = (name) => url.searchParams.get(name)?.replace(/^eq\./, '');
    // Accessible sans compte, comme avec les droits réels.
    if (url.pathname === '/rest/v1/rpc/list_spots') {
      const added = db.vendorSpots.filter((s) => s.published).map((s) => ({ ...s, ...noted(s.id), menu: s.menu ?? null, equipments: [], top_rated: false, is_test: false, address: s.landmark ? `${s.address} · ${s.landmark}` : s.address }));
      return send(200, [...SPOTS.map(spotRow), ...added]);
    }
    if (url.pathname === '/rest/v1/rpc/spot_reviews') {
      const name = (id) => [...users.values()].find((u) => u.id === id)?.name || 'Utilisateur';
      return send(200, db.reviews
        .filter((r) => r.spot_id === body.p_spot && r.user_id !== me?.id && !db.blocks.some((b) => b.user_id === me?.id && b.blocked_id === r.user_id))
        .map((r) => ({ id: r.id, author_id: r.user_id, author: name(r.user_id), commune: r.commune, stars: r.stars, body: r.body, updated_at: r.updated_at })));
    }
    const day = new Date('2026-11-26T19:00:00Z').toISOString().slice(0, 10);
    if (url.pathname === '/rest/v1/rpc/spot_closures') return send(200, db.vendorSpots.filter((s) => s.published && s.closed_until).map((s) => ({ spot_id: s.id, closed_until: s.closed_until })));
    if (url.pathname === '/rest/v1/rpc/spot_replies') return send(200, db.reviews.filter((r) => r.spot_id === body.p_spot && r.reply).map((r) => ({ review_id: r.id, mine: r.user_id === me?.id, reply: r.reply })));
    if (url.pathname === '/rest/v1/rpc/record_event') {
      const spot = db.vendorSpots.find((s) => s.id === body.p_spot && s.published && s.owner !== me?.id);
      if (spot) db.events.push({ spot_id: spot.id, kind: body.p_kind, day });
      return send(204);
    }
    if (url.pathname === '/rest/v1/rpc/spot_media') {
      const live = db.vendorSpots.some((s) => s.id === body.p_spot && s.published);
      return send(200, live ? db.videos.filter((v) => v.spot_id === body.p_spot && v.status === 'approved') : []);
    }
    if (url.pathname === '/rest/v1/reports' && req.method === 'POST') { db.reports.push({ ...body, id: uuid(), status: 'open', created_at: now(), reporter_id: me?.id ?? null }); return send(201); }
    if (!me) return refuse(401, 'not_authenticated');
    if (url.pathname === '/auth/v1/user') return send(200, publicUser(me));
    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      const name = url.pathname.split('/').pop();
      if (adminRoute({ name, body, me, users, db, send, now, uuid }) !== false) return;
    }
    if (url.pathname === '/rest/v1/profiles') {
      if (url.searchParams.get('id') !== `eq.${me.id}`) return send(200, []);
      if (req.method === 'PATCH') { me.name = body.display_name; return send(200, [{ id: me.id }]); }
      return send(200, [{ display_name: me.name }]);
    }
    if (/vendor_(videos|add_video|order_videos|delete_video)$/.test(url.pathname)) {
      const action = url.pathname.split('/').pop();
      const own = db.videos.filter((v) => v.owner === me.id);
      if (action === 'vendor_videos') return send(200, own);
      if (action === 'vendor_add_video') {
        const spot = db.vendorSpots.find((s) => s.owner === me.id);
        if (!spot || !db.files.has(body.p_path) || !body.p_path.startsWith(`${me.id}/`)) return send(400, { code: 'P0001', message: 'VIDEO_INVALIDE file' });
        const video = { id: uuid(), owner: me.id, spot_id: spot.id, path: body.p_path, caption: body.p_caption, duration: body.p_duration, status: 'pending', refusal: '', created_at: '2026-11-26T18:00:00Z', reviewed_at: null };
        db.videos.push(video);
        return send(200, video.id);
      }
      if (action === 'vendor_order_videos') {
        db.videos = [...body.p_ids.map((id) => own.find((v) => v.id === id)).filter(Boolean), ...db.videos.filter((v) => !body.p_ids.includes(v.id) || v.owner !== me.id)];
        return send(204);
      }
      const gone = own.find((v) => v.id === body.p_id);
      if (!gone) return send(400, { code: 'P0001', message: 'Vidéo introuvable' });
      db.videos = db.videos.filter((v) => v !== gone);
      return send(200, gone.path);
    }
    if (url.pathname.startsWith('/rest/v1/rpc/vendor_')) {
      const spot = db.vendorSpots.find((s) => s.owner === me.id);
      const action = url.pathname.split('/').pop();
      if (action === 'vendor_space') {
        if (!spot) return send(200, null);
        const name = (id) => [...users.values()].find((u) => u.id === id)?.name || 'Utilisateur';
        const stats = new Map();
        for (const e of db.events.filter((e) => e.spot_id === spot.id)) stats.set(`${e.day} ${e.kind}`, { day: e.day, kind: e.kind, n: (stats.get(`${e.day} ${e.kind}`)?.n ?? 0) + 1 });
        return send(200, {
          spot: { ...spot, closed_until: spot.closed_until ?? null, menu: spot.menu ?? null, pending_identity: spot.pending_identity ?? null, published_at: spot.published ? '2026-11-26T12:00:00Z' : null },
          reviews: db.reviews.filter((r) => r.spot_id === spot.id).map((r) => ({ id: r.id, author: name(r.user_id), commune: r.commune, stars: r.stars, body: r.body, created_at: r.updated_at, updated_at: r.updated_at, reply: r.reply ?? '' })),
          stats: [...stats.values()],
        });
      }
      if (!spot?.published) return send(400, { code: 'P0001', message: 'Spot pas encore en ligne' });
      if (action === 'vendor_save_hours') spot.hours = body.p_hours;
      if (action === 'vendor_close') spot.closed_until = body.p_until;
      if (action === 'vendor_save_phone') spot.phone = body.p_phone || null;
      if (action === 'vendor_save_menu') {
        const star = body.p_menu[body.p_star];
        Object.assign(spot, { menu: body.p_menu.length ? body.p_menu : null, dishes: star ? [star, ...body.p_menu.filter((m) => m !== star)].slice(0, 3) : [], price_min: body.p_min, price_max: body.p_max });
      }
      if (action === 'vendor_request_identity') spot.pending_identity = body.p;
      if (action === 'vendor_reply') db.reviews.find((r) => r.id === body.p_review && r.spot_id === spot.id).reply = body.p_text;
      return send(204);
    }
    if (url.pathname === '/rest/v1/rpc/my_spot') return send(200, db.vendorSpots.filter((s) => s.owner === me.id));
    if (url.pathname === '/rest/v1/rpc/submit_spot') {
      // Les contrôles détaillés sont vérifiés sur le vrai moteur SQL (supabase/tests).
      const { dish_name: dish, dish_price: price, ...p } = body.p;
      const mine = db.vendorSpots.find((s) => s.owner === me.id);
      if (mine?.published) return send(400, { code: 'P0001', message: 'Spot déjà en ligne' });
      const row = { ...p, phone: p.phone || null, dishes: dish ? [{ name: dish, price }] : [], owner: me.id, id: mine?.id ?? `v-${nextId++}`, published: false, refusal: '' };
      db.vendorSpots = [...db.vendorSpots.filter((s) => s !== mine), row];
      return send(200, row.id);
    }
    if (url.pathname === '/rest/v1/rpc/delete_my_account') {
      users.delete(me.phone);
      db.reviews = db.reviews.filter((r) => r.user_id !== me.id);
      db.blocks = db.blocks.filter((b) => b.user_id !== me.id && b.blocked_id !== me.id);
      db.libraries.delete(me.id);
      db.vendorSpots = db.vendorSpots.filter((s) => s.owner !== me.id);
      db.videos = db.videos.filter((v) => v.owner !== me.id);
      return send(204);
    }
    if (url.pathname === '/rest/v1/reviews') {
      const mine = (r) => r.user_id === me.id && (!eq('spot_id') || r.spot_id === eq('spot_id'));
      if (req.method === 'GET') return send(200, db.reviews.filter(mine));
      if (req.method === 'POST') {
        db.reviews.push({ ...body, id: uuid(), user_id: me.id, updated_at: '2026-11-26T19:00:00Z' });
        return send(201);
      }
      const found = db.reviews.filter(mine);
      if (req.method === 'PATCH') found.forEach((r) => Object.assign(r, body));
      if (req.method === 'DELETE') db.reviews = db.reviews.filter((r) => !found.includes(r));
      return send(200, found.map((r) => ({ id: r.id })));
    }
    if (url.pathname === '/rest/v1/blocks') {
      if (req.method === 'POST') { db.blocks.push({ ...body, user_id: me.id }); return send(201); }
      if (req.method === 'DELETE') { db.blocks = db.blocks.filter((b) => !(b.user_id === me.id && b.blocked_id === eq('blocked_id'))); return send(204); }
      return send(200, db.blocks.filter((b) => b.user_id === me.id));
    }
    if (url.pathname === '/rest/v1/libraries') {
      const lists = db.libraries.get(me.id);
      if (req.method === 'GET') return send(200, lists ? [{ lists }] : []);
      if (req.method === 'PATCH') {
        if (!lists) return send(200, []);
        db.libraries.set(me.id, body.lists);
        return send(200, [{ user_id: me.id }]);
      }
      db.libraries.set(me.id, body.lists);
      return send(201);
    }
    refuse(404, 'unknown');
  });

  return new Promise((resolve) => server.listen(FAKE_PORT, '127.0.0.1', () => resolve({ users, db, close: () => server.close() })));
}
