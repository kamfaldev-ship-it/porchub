/** Fonctions d'administration du faux serveur. Les vrais droits sont vérifiés sur le moteur SQL (supabase/tests). */
import { SPOTS } from '../src/data/spots.ts';

const LEVEL = { reader: 1, moderator: 2, admin: 3 };
const COMMUNES = ['Cocody', 'Yopougon', 'Marcory', 'Plateau', 'Treichville', 'Abobo', 'Koumassi', 'Port-Bouët', 'Attécoubé', 'Adjamé', 'Anyama', 'Bingerville', 'Songon'];
export const ADMIN_DEFAULTS = () => ({
  refusal_reasons: ['Vidéo trop sombre', 'Prix non visibles', 'Hors sujet', 'Contenu inapproprié', 'Doublon'],
  video_criteria: ['Cadre ok', 'Prix visibles'],
  sensitive_words: ['arnaque', 'escroc', 'voleur', 'menteur', 'merde', 'connard'],
  density_min: 5,
});

/** Répond aux appels « rpc/admin_* », « my_notices » et « seen_notice » ; `false` si l'appel n'en est pas un. */
export function adminRoute({ name, body, me, users, db, send, now, uuid }) {
  const err = (message, status = 400) => send(status, { code: 'P0001', message });
  const role = db.admins.get(me.id)?.role;
  const at = (min) => {
    if ((LEVEL[role] ?? 0) < LEVEL[min]) {
      err('ADMIN_REFUSE');
      return false;
    }
    return true;
  };
  const people = () => [...users.values()];
  const person = (id) => people().find((u) => u.id === id);
  const nameOf = (id) => person(id)?.name || 'Utilisateur';
  const mask = (phone) => (phone ? `${phone.slice(3, 5)} •• •• ${phone.slice(9, 11)} ${phone.slice(11, 13)}` : '');
  const log = (action, type, id, detail = '') => db.adminLog.push({ action, type, id: String(id), detail, at: now() });
  const status = (s) => (s.suspended_at ? 'suspended' : s.published ? 'active' : s.refusal ? 'refused' : 'pending');
  const flags = (r) => ({
    reports: db.reports.filter((p) => p.review_id === r.id && p.status === 'open').length,
    sensitive: db.settings.sensitive_words.some((w) => r.body?.toLowerCase().includes(w.toLowerCase())),
  });
  const queued = (r) => r.status !== 'hidden' && !r.moderated && (flags(r).reports > 0 || flags(r).sensitive);
  const todo = () => ({
    spots: db.vendorSpots.filter((s) => status(s) === 'pending').length,
    identities: db.vendorSpots.filter((s) => s.pending_identity).length,
    videos: db.videos.filter((v) => v.status === 'pending').length,
    reviews: db.reviews.filter(queued).length,
    reports: db.reports.filter((r) => r.status === 'open').length,
  });
  const testRow = (s) => ({ id: s.id, name: s.name, type: s.type, commune: s.commune, status: 'active', is_test: true, owner_id: null, identity: false, videos: 0, videos_pending: 0, rating: s.rating, reviews: s.reviews, views: 0, created_at: null, submitted_at: null });
  const vendorRow = (s) => ({
    id: s.id, name: s.name, type: s.type, commune: s.commune, status: status(s), is_test: false, owner_id: s.owner, identity: !!s.pending_identity,
    videos: db.videos.filter((v) => v.spot_id === s.id && v.status === 'approved').length,
    videos_pending: db.videos.filter((v) => v.spot_id === s.id && v.status === 'pending').length,
    rating: 0, reviews: db.reviews.filter((r) => r.spot_id === s.id).length, views: db.events.filter((e) => e.spot_id === s.id && e.kind === 'view').length,
    created_at: s.submitted_at, submitted_at: s.submitted_at,
  });
  const spotName = (id) => db.vendorSpots.find((s) => s.id === id)?.name ?? SPOTS.find((s) => s.id === id)?.name ?? id;
  const own = (id) => db.vendorSpots.find((s) => s.id === id);

  switch (name) {
    case 'my_notices':
      return send(200, db.notices.filter((n) => n.user_id === me.id && !n.seen_at).map(({ id, message, created_at }) => ({ id, message, created_at })));
    case 'seen_notice':
      db.notices.filter((n) => n.id === body.p_id && n.user_id === me.id).forEach((n) => (n.seen_at = now()));
      return send(204);
    case 'admin_me':
      return send(200, role ? { id: me.id, role, name: me.name || 'Utilisateur', alerts: db.admins.get(me.id).alerts, todo: todo() } : null);
  }
  if (!name.startsWith('admin_')) return false;
  if (db.broken.has(name)) return send(500, { code: 'XX000', message: 'panne simulée' });
  if (!at('reader')) return true;
  const day = 86400000;

  switch (name) {
    case 'admin_save_alerts':
      db.admins.get(me.id).alerts = { spots: !!body.p.spots, videos: !!body.p.videos, reports: !!body.p.reports };
      return send(204);
    case 'admin_dashboard': {
      const days = [7, 30, 90].includes(body.p_days) ? body.p_days : 7;
      const today = Date.parse(now().slice(0, 10));
      return send(200, {
        days, spots: db.vendorSpots.length, spots_new: db.vendorSpots.length, active: SPOTS.length + db.vendorSpots.filter((s) => s.published).length, active_new: 0,
        users: users.size, users_new: users.size, users_active: users.size, videos: db.videos.filter((v) => v.status === 'approved').length, videos_new: 0,
        reviews: db.reviews.length, reviews_new: db.reviews.length, contacts: 3, contacts_before: 2, views: 12, views_before: 10, todo: todo(),
        top: db.vendorSpots.filter((s) => s.published).map((s) => ({ id: s.id, name: s.name, views: 12, calls: 3 })),
        latest: [...db.vendorSpots.map((s) => ({ kind: 'spot', id: s.id, name: s.name, commune: s.commune, at: s.submitted_at })), ...people().map((u) => ({ kind: 'user', id: u.id, name: u.name || 'Utilisateur', commune: '', at: u.created_at }))].slice(0, 6),
        series: Array.from({ length: days }, (_, i) => ({ day: new Date(today - (days - 1 - i) * day).toISOString().slice(0, 10), spots: i === days - 1 ? db.vendorSpots.length : 0, users: i % 3 === 0 ? 1 : 0 })),
      });
    }
    case 'admin_spots':
      return send(200, [...db.vendorSpots.map(vendorRow), ...SPOTS.map(testRow)], db.slow.has(name) ? 1500 : 0);
    case 'admin_spot': {
      const s = own(body.p_id);
      const t = SPOTS.find((x) => x.id === body.p_id);
      if (!s && !t) return send(200, null);
      const stat = { now: 4, before: 2 };
      const base = s
        ? { ...s, owner_id: s.owner, owner_name: nameOf(s.owner), status: status(s), is_test: false, admin_note: s.admin_note ?? '', pending_identity: s.pending_identity ?? null, closed_until: s.closed_until ?? null, published_at: null, suspended_at: s.suspended_at ?? null, rating: 0, reviews: 0, refusal: s.refusal ?? '' }
        : { id: t.id, name: t.name, type: t.type, commune: t.commune, address: t.address, landmark: '', latitude: t.latitude, longitude: t.longitude, hours: t.hours, price_min: t.priceMin, price_max: t.priceMax, dishes: t.dishes, status: 'active', refusal: '', is_test: true, owner_id: null, owner_name: '', pending_identity: null, admin_note: '', closed_until: null, submitted_at: null, published_at: null, suspended_at: null, rating: t.rating, reviews: t.reviews };
      return send(200, {
        ...base, has_phone: true, stats: { view: stat, call: stat, route: stat, favorite: stat },
        videos: db.videos.filter((v) => v.spot_id === body.p_id).map(({ id, path, caption, duration, status: st, refusal, created_at }) => ({ id, path, caption, duration, status: st, refusal, created_at })),
        log: db.adminLog.filter((l) => l.type === 'spot' && l.id === body.p_id).map((l) => ({ label: l.action, detail: l.detail, at: l.at })).reverse(),
      });
    }
    case 'admin_validate_spot': {
      if (!at('moderator')) return true;
      const s = own(body.p_id);
      if (!s) return err('Restaurant introuvable');
      if ((s.submitted_at ?? null) !== (body.p_seen ?? null)) return err('MODIFIE');
      Object.assign(s, { published: true, refusal: '', suspended_at: null });
      log('Restaurant validé', 'spot', s.id);
      return send(204);
    }
    case 'admin_refuse_spot':
    case 'admin_suspend_spot': {
      if (!at('moderator')) return true;
      const s = own(body.p_id);
      if (!s) return err('Restaurant introuvable');
      if ((body.p_reason ?? '').trim().length < 2) return err('MOTIF');
      if (name === 'admin_refuse_spot') s.refusal = body.p_reason;
      else Object.assign(s, { published: false, suspended_at: now(), refusal: `Spot suspendu par l’équipe PorcHub : ${body.p_reason}` });
      log(name === 'admin_refuse_spot' ? 'Restaurant refusé' : 'Restaurant suspendu', 'spot', s.id, body.p_reason);
      return send(204);
    }
    case 'admin_identity': {
      if (!at('moderator')) return true;
      const s = own(body.p_id);
      if (!s?.pending_identity) return err('Aucune demande');
      if (JSON.stringify(s.pending_identity) !== JSON.stringify(body.p_seen)) return err('MODIFIE');
      if (body.p_accept) Object.assign(s, s.pending_identity);
      s.pending_identity = null;
      return send(204);
    }
    case 'admin_save_note':
      if (!at('moderator')) return true;
      own(body.p_id).admin_note = body.p_text;
      return send(204);
    case 'admin_spot_phone':
      if (!at('moderator')) return true;
      return send(200, '+2250700000044');
    case 'admin_videos':
      return send(200, db.videos.filter((v) => v.status === 'pending').map((v, i) => ({ ...v, spot_name: spotName(v.spot_id), commune: own(v.spot_id)?.commune ?? '', spot_status: own(v.spot_id) ? status(own(v.spot_id)) : 'active', rank: i + 1, size: 6291456 })));
    case 'admin_video_decide': {
      if (!at('moderator')) return true;
      const v = db.videos.find((x) => x.id === body.p_id && x.status === 'pending');
      if (!v) return err('Vidéo introuvable');
      if (!body.p_approve && (body.p_reason ?? '').trim().length < 2) return err('MOTIF');
      Object.assign(v, { status: body.p_approve ? 'approved' : 'refused', refusal: body.p_approve ? '' : body.p_reason });
      log(body.p_approve ? 'Vidéo approuvée' : 'Vidéo refusée', 'spot', v.spot_id, body.p_reason);
      return send(204);
    }
    case 'admin_delete_video': {
      if (!at('moderator')) return true;
      const v = db.videos.find((x) => x.id === body.p_id);
      if (!v) return err('Vidéo introuvable');
      db.videos = db.videos.filter((x) => x !== v);
      return send(200, v.path);
    }
    case 'admin_reviews':
      return send(200, db.reviews.filter(queued).map((r) => ({ ...r, spot_name: spotName(r.spot_id), author_id: r.user_id, author: nameOf(r.user_id), author_since: person(r.user_id)?.created_at, author_reviews: db.reviews.filter((x) => x.user_id === r.user_id).length, ...flags(r) })));
    case 'admin_review_decide': {
      if (!at('moderator')) return true;
      const r = db.reviews.find((x) => x.id === body.p_id);
      if (!r) return err('Avis introuvable');
      if (!body.p_keep && (body.p_reason ?? '').trim().length < 2) return err('MOTIF');
      r.moderated = true;
      if (!body.p_keep) r.status = 'hidden';
      db.reports.filter((p) => p.review_id === r.id && p.status === 'open').forEach((p) => (p.status = body.p_keep ? 'rejected' : 'removed'));
      return send(204);
    }
    case 'admin_delete_review':
      if (!at('moderator')) return true;
      db.reviews = db.reviews.filter((r) => r.id !== body.p_id);
      return send(204);
    case 'admin_reports':
      return send(200, db.reports.filter((r) => r.status === 'open').map((r) => {
        const review = db.reviews.find((x) => x.id === r.review_id);
        return {
          id: r.id, reason: r.reason, created_at: r.created_at, status: r.status, spot_id: r.spot_id, spot_name: spotName(r.spot_id),
          reporter: r.reporter_id ? nameOf(r.reporter_id) : '', reporter_vendor: db.vendorSpots.some((s) => s.owner === r.reporter_id),
          review_id: r.review_id ?? null, review_text: review?.body ?? '', review_author: review ? nameOf(review.user_id) : '', review_stars: review?.stars ?? null, review_status: review?.status ?? null,
        };
      }));
    case 'admin_report_decide': {
      if (!at('moderator')) return true;
      const r = db.reports.find((x) => x.id === body.p_id && x.status === 'open');
      if (!r) return err('Signalement introuvable');
      if (body.p_action === 'warn') {
        if ((body.p_message ?? '').trim().length < 2) return err('MOTIF');
        const author = db.reviews.find((x) => x.id === r.review_id)?.user_id ?? own(r.spot_id)?.owner;
        db.notices.push({ id: uuid(), user_id: author, message: body.p_message, created_at: now(), seen_at: null });
      }
      if (body.p_action === 'remove') {
        const review = db.reviews.find((x) => x.id === r.review_id);
        if (review) review.status = 'hidden';
        else if (own(r.spot_id)) Object.assign(own(r.spot_id), { published: false, suspended_at: now() });
      }
      r.status = { remove: 'removed', warn: 'warned', reject: 'rejected' }[body.p_action];
      return send(204);
    }
    case 'admin_users':
      return send(200, people().map((u) => ({
        id: u.id, name: u.name || 'Utilisateur', phone: mask(u.phone), commune: db.reviews.find((r) => r.user_id === u.id)?.commune ?? '',
        created_at: u.created_at, last_seen: u.last_sign_in_at ?? null, reviews: db.reviews.filter((r) => r.user_id === u.id).length,
        suspended: db.suspended.has(u.id), vendor: db.vendorSpots.some((s) => s.owner === u.id), team: db.admins.has(u.id),
      })));
    case 'admin_user': {
      const u = person(body.p_id);
      if (!u) return send(200, null);
      const spot = db.vendorSpots.find((s) => s.owner === u.id);
      return send(200, {
        id: u.id, name: u.name || 'Utilisateur', phone: mask(u.phone), commune: db.reviews.find((r) => r.user_id === u.id)?.commune ?? '',
        created_at: u.created_at, last_seen: u.last_sign_in_at ?? null, suspended: db.suspended.has(u.id), suspension: db.suspended.get(u.id) ?? '',
        team: db.admins.get(u.id)?.role ?? null, reviews: db.reviews.filter((r) => r.user_id === u.id).length, reviews_new: 0,
        favorites: (db.libraries.get(u.id) ?? []).reduce((n, l) => n + l.spotIds.length, 0), reports_received: 0,
        spot: spot ? { id: spot.id, name: spot.name } : null,
        history: [...db.reviews.filter((r) => r.user_id === u.id).map((r) => ({ label: `Avis ${r.stars} étoiles sur ${spotName(r.spot_id)}`, at: r.updated_at })), { label: 'Inscription', at: u.created_at }],
      });
    }
    case 'admin_reveal_phone':
      if (!at('moderator')) return true;
      if ((body.p_reason ?? '').trim().length < 5) return err('MOTIF');
      return send(200, `+${person(body.p_id).phone}`);
    case 'admin_warn':
      if (!at('moderator')) return true;
      db.notices.push({ id: uuid(), user_id: body.p_id, message: body.p_message, created_at: now(), seen_at: null });
      return send(204);
    case 'admin_suspend_user':
    case 'admin_unsuspend_user':
    case 'admin_delete_user': {
      if (!at('admin')) return true;
      if (body.p_id === me.id || db.admins.has(body.p_id)) return err('EQUIPE');
      if (name === 'admin_suspend_user') db.suspended.set(body.p_id, body.p_reason);
      if (name === 'admin_unsuspend_user') db.suspended.delete(body.p_id);
      if (name === 'admin_delete_user') {
        const u = person(body.p_id);
        for (const [k, v] of users) if (v === u) users.delete(k);
        db.reviews = db.reviews.filter((r) => r.user_id !== u.id);
        db.vendorSpots = db.vendorSpots.filter((s) => s.owner !== u.id);
        db.videos = db.videos.filter((v) => v.owner !== u.id);
      }
      return send(204);
    }
    case 'admin_communes':
      return send(200, {
        density_min: db.settings.density_min,
        rows: COMMUNES.map((c) => {
          const tests = SPOTS.filter((s) => s.commune === c).length;
          const real = db.vendorSpots.filter((s) => s.commune === c && s.published).length;
          return { commune: c, spots: tests + real, real, pending: db.vendorSpots.filter((s) => s.commune === c && status(s) === 'pending').length, views: real * 12 };
        }),
      });
    case 'admin_settings_read':
      return send(200, { settings: db.settings, team: [...db.admins.entries()].map(([id, a]) => ({ id, name: nameOf(id), role: a.role, phone: `+${person(id)?.phone}`, last_seen: person(id)?.last_sign_in_at ?? null })) });
    case 'admin_save_setting':
      if (!at('admin')) return true;
      db.settings[body.p_key] = body.p_value;
      return send(204);
    case 'admin_invite': {
      if (!at('admin')) return true;
      const digits = String(body.p_phone).replace(/\D/g, '');
      const u = users.get(digits.length === 10 ? `225${digits}` : digits);
      if (!u) return err('INCONNU');
      db.admins.set(u.id, { role: body.p_role, alerts: { spots: true, videos: true, reports: true } });
      return send(204);
    }
    case 'admin_set_role':
      if (!at('admin')) return true;
      if (body.p_id === me.id) return err('SOI');
      if (body.p_role) db.admins.get(body.p_id).role = body.p_role;
      else db.admins.delete(body.p_id);
      return send(204);
    case 'admin_search': {
      const q = String(body.p_q).toLowerCase();
      return send(200, {
        spots: [...db.vendorSpots, ...SPOTS].filter((s) => s.name.toLowerCase().includes(q)).slice(0, 5).map((s) => ({ id: s.id, name: s.name, commune: s.commune })),
        users: people().filter((u) => (u.name || '').toLowerCase().includes(q)).slice(0, 5).map((u) => ({ id: u.id, name: u.name })),
        reviews: db.reviews.filter((r) => r.body?.toLowerCase().includes(q)).slice(0, 5).map((r) => ({ id: r.id, author_id: r.user_id, author: nameOf(r.user_id), spot_id: r.spot_id, body: r.body })),
      });
    }
  }
  return err('unknown', 404);
}
