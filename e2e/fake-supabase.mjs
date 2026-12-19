/** Faux serveur Supabase pour le robot : comptes en mémoire, mêmes adresses que les vrais services. */
import { createServer } from 'node:http';
import { SPOTS } from '../src/data/spots.ts';
import { ADMIN_DEFAULTS, adminRoute } from './fake-admin.mjs';

export const FAKE_PORT = 54999;
export const FAKE_ENV = { EXPO_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${FAKE_PORT}`, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_robot' };

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

export function fakeSupabase() {
  const users = new Map(); // numéro 225XXXXXXXXXX → { id, phone, name, password, pin?, recup?, fails? }
  let nextId = 1;
  // Données partagées entre les « téléphones » du robot.
  const db = { reviews: [], blocks: [], libraries: new Map(), reports: [], vendorSpots: [], offers: [], events: [], videos: [], files: new Map(), admins: new Map(), adminLog: [], settings: ADMIN_DEFAULTS(), notices: [], suspended: new Map(), broken: new Set(), slow: new Set() };
  // Un compte vendeur peut avoir plusieurs spots ; `active` retient celui que la gestion affiche (comme profiles.active_spot).
  const active = new Map();
  const owned = (id) => db.vendorSpots.filter((s) => s.owner === id);
  const current = (id) => owned(id).find((s) => s.id === active.get(id)) ?? owned(id)[0];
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
  const publicUser = (u) => ({ id: u.id, aud: 'authenticated', role: 'authenticated', phone: u.phone ?? '', email: u.email ?? '', app_metadata: { provider: u.email ? 'email' : 'phone' }, user_metadata: {}, created_at: '2026-11-26T19:00:00Z' });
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
    // Photos de profil : dossier « avatars », un fichier par personne.
    const avatarUpload = '/storage/v1/object/avatars/';
    if (url.pathname.startsWith(avatarUpload) && req.method === 'POST') {
      const path = url.pathname.slice(avatarUpload.length);
      db.files.set(`avatars/${path}`, { bytes, type: req.headers['content-type'] });
      return send(200, { Key: `avatars/${path}`, Id: path });
    }
    const avatarSign = '/storage/v1/object/sign/avatars/';
    if (url.pathname.startsWith(avatarSign) && req.method === 'POST') {
      const path = url.pathname.slice(avatarSign.length);
      return db.files.has(`avatars/${path}`) ? send(200, { signedURL: `/object/sign/videos/avatars/${path}?token=robot` }) : send(400, { error: 'Object not found' });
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
    if (url.pathname === '/storage/v1/object/list/avatars') return send(200, [...db.files.keys()].filter((k) => k.startsWith(`avatars/${body.prefix}/`)).map((k) => ({ name: k.slice(`avatars/${body.prefix}/`.length) })));
    if (url.pathname === '/storage/v1/object/avatars' && req.method === 'DELETE') { body.prefixes.forEach((k) => db.files.delete(`avatars/${k}`)); return send(200, []); }
    if (url.pathname === '/storage/v1/object/list/videos') return send(200, [...db.files.keys()].filter((k) => k.startsWith(`${body.prefix}/`)).map((k) => ({ name: k.slice(body.prefix.length + 1) })));
    if (url.pathname === '/storage/v1/object/videos' && req.method === 'DELETE') { body.prefixes.forEach((k) => db.files.delete(k)); return send(200, []); }
    const phone = body.phone?.replace('+', '');

    // Connexion par numéro (décision du 5 décembre 2026) : mot de passe Supabase = secret du téléphone (client)
    // ou mot à usage unique rendu par la fonction « compte » après le code à 4 chiffres (vendeur, équipe).
    if (url.pathname === '/auth/v1/token' && url.searchParams.get('grant_type') === 'password') {
      const user = users.get(phone);
      if (!user || !user.password || user.password !== body.password) return refuse(400, 'invalid_credentials');
      user.last_sign_in_at = now();
      return send(200, session(user));
    }
    if (url.pathname === '/auth/v1/token') {
      const user = [...users.values()].find((u) => `r-${u.id}` === body.refresh_token);
      if (!user) return refuse(400, 'invalid_grant');
      return send(200, session(user));
    }
    if (url.pathname === '/functions/v1/compte') {
      const answer = (status, extra) => send(status, { ok: status === 200, ...extra });
      const no = (status, erreur, extra = {}) => answer(status, { erreur, ...extra });
      const tel = /^0\d{9}$/.test(body.numero ?? '') ? `225${body.numero}` : null;
      const easy = (c) => { const d = [...c].map(Number); const st = d.slice(1).map((x, i) => x - d[i]); return [0, 1, -1].some((v) => st.every((p) => p === v)); };
      const word = () => `mot-${nextId++}-${'x'.repeat(36)}`;
      const who = caller(req);
      // Code WhatsApp (VerifyWay) : éteint par défaut, comme sur le vrai projet. FAKE_OTP=1 l'allume ; le bon code est toujours 654321.
      const otpOn = process.env.FAKE_OTP === '1';
      const otpRefus = () => (body.otp === undefined || body.otp === '' ? no(409, 'OTP_REQUIS') : body.otp === '654321' ? null : no(401, 'OTP_FAUX', { restants: 4 }));
      switch (body.action) {
        case 'otp_statut':
          return answer(200, { actif: otpOn });
        case 'otp_envoyer': {
          if (!tel || !['creation', 'recuperation'].includes(body.contexte)) return no(400, 'DONNEES');
          if (!otpOn) return answer(200, { envoye: false });
          if (body.contexte === 'creation' && users.has(tel)) return no(409, 'NUMERO_PRIS', { vendeur: !!users.get(tel).pin });
          if (body.contexte === 'recuperation' && !users.has(tel)) return no(404, 'NUMERO_INCONNU');
          return answer(200, { envoye: true, minutes: 10 });
        }
        case 'client_creer': {
          if (!tel || !body.prenom?.trim() || !/^[A-Za-z0-9_-]{32,128}$/.test(body.secret ?? '')) return no(400, 'DONNEES');
          if (users.has(tel)) return no(409, 'NUMERO_PRIS', { vendeur: !!users.get(tel).pin });
          if (otpOn && otpRefus()) return otpRefus();
          users.set(tel, { id: uuid(), phone: tel, name: body.prenom.trim(), password: body.secret, created_at: now(), last_sign_in_at: now() });
          return answer(200, {});
        }
        case 'vendeur_creer': {
          if (!tel || !body.prenom?.trim() || !/^\d{4}$/.test(body.code ?? '')) return no(400, 'DONNEES');
          if (easy(body.code)) return no(400, 'CODE_SIMPLE');
          if (users.has(tel)) return no(409, 'NUMERO_PRIS');
          if (otpOn && otpRefus()) return otpRefus();
          const mot = word();
          users.set(tel, { id: uuid(), phone: tel, name: body.prenom.trim(), password: mot, pin: body.code, created_at: now(), last_sign_in_at: now() });
          return answer(200, { mot });
        }
        case 'vendeur_connexion': {
          const user = tel && users.get(tel);
          if (!user) return no(404, 'NUMERO_INCONNU');
          if (!user.pin) return no(409, 'PAS_DE_CODE');
          if ((user.fails ?? 0) >= 5) return no(423, 'BLOQUE', { jusqua: '2026-11-26T19:15:00Z', definitif: false });
          if (user.pin !== body.code) { user.fails = (user.fails ?? 0) + 1; return user.fails >= 5 ? no(423, 'BLOQUE', { jusqua: '2026-11-26T19:15:00Z', definitif: false }) : no(401, 'CODE_FAUX', { restants: 5 - user.fails }); }
          user.fails = 0;
          user.password = word();
          return answer(200, { mot: user.password });
        }
        case 'definir_code': {
          if (!who) return no(401, 'CONNEXION');
          if (easy(body.code ?? '')) return no(400, 'CODE_SIMPLE');
          who.pin = body.code;
          return answer(200, {});
        }
        case 'recuperer': {
          const user = tel && users.get(tel);
          if (body.otp !== undefined) {
            if (!otpOn) return no(409, 'OTP_INACTIF');
            if (otpRefus()) return otpRefus();
            if (!user) return no(401, 'OTP_FAUX');
            user.recup = '654321'; // même suite que le code de l'équipe : la preuve est faite
          }
          const preuve = body.otp !== undefined ? '654321' : body.recup;
          if (!user || !user.recup || user.recup !== preuve) return no(401, 'RECUP_FAUX');
          if (user.pin || body.code !== undefined) {
            if (!/^\d{4}$/.test(body.code ?? '')) return no(409, 'CODE_REQUIS');
            user.pin = body.code; user.password = word(); user.recup = null; user.fails = 0;
            return answer(200, { mot: user.password });
          }
          user.password = body.secret; user.recup = null;
          return answer(200, {});
        }
        case 'admin_recuperation': {
          const role = who && db.admins.get(who.id)?.role;
          if (role !== 'admin' && role !== 'moderator') return no(403, 'ADMIN_REFUSE');
          const user = [...users.values()].find((u) => u.id === body.utilisateur);
          if (!user) return no(409, 'PAS_DE_NUMERO');
          user.recup = '482913'; user.fails = 0;
          db.adminLog.push({ id: uuid(), admin_id: who.id, action: 'code_recuperation', target: body.utilisateur, detail: 'valable 24 h', created_at: now() });
          return answer(200, { code: user.recup, expire: '2026-11-27T19:00:00Z' });
        }
      }
      return no(404, 'ACTION');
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
    if (url.pathname === '/rest/v1/rpc/active_offers') return send(200, db.offers.filter((o) => !o.stopped && Date.parse(o.ends_at) > Date.now() && db.vendorSpots.some((s) => s.id === o.spot_id && s.published)).map(({ spot_id, title, details, price, old_price, discount, ends_at }) => ({ spot_id, title, details, price, old_price, discount, ends_at })));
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
    if (url.pathname === '/rest/v1/rpc/a_un_code') return send(200, !!me.pin);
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
        const spot = current(me.id);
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
    if (/rpc\/vendor_(my_offer|offer_publish|offer_stop)$/.test(url.pathname)) {
      const spot = current(me.id)?.published ? current(me.id) : undefined;
      if (!spot) return send(400, { code: 'P0001', message: 'Spot pas encore en ligne' });
      const action = url.pathname.split('/').pop();
      const live = () => db.offers.filter((o) => o.spot_id === spot.id && !o.stopped && Date.parse(o.ends_at) > Date.now());
      if (action === 'vendor_my_offer') return send(200, live().slice(-1));
      if (action === 'vendor_offer_stop') { live().forEach((o) => { o.stopped = true; }); return send(204); }
      live().forEach((o) => { o.stopped = true; });
      db.offers.push({ id: uuid(), spot_id: spot.id, title: body.p_title, details: body.p_details, price: body.p_price, old_price: body.p_old_price, discount: body.p_old_price ? body.p_old_price - body.p_price : body.p_discount, ends_at: new Date(Date.now() + body.p_hours * 3600e3).toISOString() });
      return send(200, uuid());
    }
    if (url.pathname === '/rest/v1/rpc/vendor_switch_spot') {
      if (!owned(me.id).some((s) => s.id === body.p_id)) return send(400, { code: 'P0001', message: 'Spot introuvable' });
      active.set(me.id, body.p_id);
      return send(204);
    }
    if (url.pathname.startsWith('/rest/v1/rpc/vendor_')) {
      const spot = current(me.id);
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
        // Seuls les plats alimentent la fiche rapide ; une étoile hors d'un plat retombe sur le premier plat.
        const plats = body.p_menu.filter((m) => !m.kind || m.kind === 'plat');
        const star = plats.includes(body.p_menu[body.p_star]) ? body.p_menu[body.p_star] : plats[0];
        Object.assign(spot, { menu: body.p_menu.length ? body.p_menu : null, dishes: star ? [star, ...plats.filter((m) => m !== star)].slice(0, 3).map(({ name, price }) => ({ name, price })) : [], price_min: body.p_min, price_max: body.p_max });
      }
      if (action === 'vendor_request_identity') spot.pending_identity = body.p;
      if (action === 'vendor_reply') db.reviews.find((r) => r.id === body.p_review && r.spot_id === spot.id).reply = body.p_text;
      return send(204);
    }
    if (url.pathname === '/rest/v1/rpc/my_spot') return send(200, [current(me.id)].filter(Boolean));
    if (url.pathname === '/rest/v1/rpc/my_spot_menu') return send(200, current(me.id)?.menu ?? null);
    if (url.pathname === '/rest/v1/rpc/my_spots') return send(200, [current(me.id), ...owned(me.id).filter((s) => s !== current(me.id))].filter(Boolean).map((s) => ({ id: s.id, name: s.name, commune: s.commune, published: s.published, refusal: s.refusal, active: s === current(me.id) })));
    if (url.pathname === '/rest/v1/rpc/submit_spot') {
      // Les contrôles détaillés sont vérifiés sur le vrai moteur SQL (supabase/tests).
      const { dish_name: dish, dish_price: price, new: adding, ...p } = body.p;
      if (adding && owned(me.id).length >= 5) return send(400, { code: 'P0001', message: 'Trop de spots' });
      const mine = adding ? undefined : current(me.id);
      if (mine?.published) return send(400, { code: 'P0001', message: 'Spot déjà en ligne' });
      // Sans « menu » (ancienne version de l'app), le menu en place reste.
      const menu = p.menu === undefined ? mine?.menu ?? null : p.menu.length ? p.menu : null;
      const row = { ...p, menu, phone: p.phone || null, dishes: dish ? [{ name: dish, price }] : [], owner: me.id, id: mine?.id ?? `v-${nextId++}`, published: false, refusal: '' };
      db.vendorSpots = [...db.vendorSpots.filter((s) => s !== mine), row];
      active.set(me.id, row.id);
      return send(200, row.id);
    }
    if (url.pathname === '/rest/v1/rpc/delete_my_account') {
      for (const [k, v] of users) if (v === me) users.delete(k);
      db.reviews = db.reviews.filter((r) => r.user_id !== me.id);
      db.blocks = db.blocks.filter((b) => b.user_id !== me.id && b.blocked_id !== me.id);
      db.libraries.delete(me.id);
      db.vendorSpots = db.vendorSpots.filter((s) => s.owner !== me.id);
      active.delete(me.id);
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
