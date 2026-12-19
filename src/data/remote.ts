/** Spots, avis, signalements, blocages et favoris en ligne. `undefined` = le serveur n'a pas répondu. */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Result } from '@/auth/backend';
import { parseMenuItems } from './details';
import type { MenuItem, Review } from './details';
import { Offer, parseOffer } from './offers';
import { Blocked, CRITERIA_NAMES, FavList, MyReview, parseLists } from './me';
import { EventKind, Identity, parseSpace, VendorSpace } from './space';
import { DayHours, isSpotType, Spot } from './spots';
import { MySpot, parseMySpot, parseSpotSummary, SpotDraft, SpotSummary, toPayload } from './vendor';
import { LocalVideo, Media, parseVideo, VendorVideo } from './videos';
import { readVideo } from '@/lib/readVideo';
import { videoStore } from '@/lib/videoStore';

export type ReviewDraft = Omit<MyReview, 'owner' | 'updatedAt'>;

export type Remote = {
  /** `false` : mode test, rien ne quitte le téléphone. */
  online: boolean;
  spots: () => Promise<Spot[] | undefined>;
  /** Les avis des autres personnes. */
  spotReviews: (spotId: string, now: number) => Promise<Review[] | undefined>;
  myReviews: (owner: string) => Promise<MyReview[] | undefined>;
  saveReview: (draft: ReviewDraft, commune: string) => Promise<Result>;
  deleteReview: (spotId: string) => Promise<Result>;
  report: (spotId: string, reason: string, reviewId?: string) => Promise<Result>;
  blocks: () => Promise<Blocked[] | undefined>;
  block: (who: Blocked) => Promise<boolean>;
  unblock: (id: string) => Promise<boolean>;
  /** `null` : ce compte n'a pas encore de favoris en ligne. */
  library: () => Promise<FavList[] | null | undefined>;
  saveLibrary: (lists: FavList[]) => Promise<boolean>;
  /** Le spot inscrit par ce compte ; `null` : aucun. */
  mySpot: () => Promise<MySpot | null | undefined>;
  /** `adding` : ajoute un spot au compte au lieu de corriger le spot actif. */
  submitSpot: (draft: SpotDraft, adding?: boolean) => Promise<Result>;
  /** Tous les spots du compte (le spot actif d'abord) ; `undefined` : lecture impossible. */
  mySpots: () => Promise<SpotSummary[] | undefined>;
  /** Choisit le spot que la gestion affiche et modifie. */
  switchSpot: (id: string) => Promise<Result>;
  /** Les réponses des vendeurs aux avis d'un spot. */
  replies: (spotId: string) => Promise<Reply[]>;
  /** Les réponses reçues par mes avis ; `undefined` si une lecture échoue. */
  myReplies: (spotIds: string[]) => Promise<{ spotId: string; reviewId: string }[] | undefined>;
  /** Compteur anonyme ; un échec est sans importance. */
  recordEvent: (spotId: string, kind: EventKind) => Promise<void>;
  /** Gestion du spot en ligne ; `null` : ce compte n'a pas de spot. */
  vendorSpace: () => Promise<VendorSpace | null | undefined>;
  saveHours: (hours: DayHours[]) => Promise<Result>;
  /** Dernier jour de fermeture, ou `null` pour rouvrir. */
  closeSpot: (until: string | null) => Promise<Result>;
  saveMenu: (menu: MenuItem[], star: number, min: number, max: number) => Promise<Result>;
  savePhone: (digits: string) => Promise<Result>;
  requestIdentity: (identity: Identity) => Promise<Result>;
  /** Un texte vide retire la réponse. */
  replyToReview: (reviewId: string, text: string) => Promise<Result>;
  /** Les vidéos publiées d'un spot ; liste vide si rien ou si le serveur ne répond pas. */
  media: (spotId: string) => Promise<Media[]>;
  /** Les vidéos du compte, dans l'ordre d'affichage. */
  videos: () => Promise<VendorVideo[] | undefined>;
  /** Adresse de lecture temporaire d'une de ses propres vidéos. */
  videoUrl: (path: string) => Promise<string | undefined>;
  uploadVideo: (video: LocalVideo, caption: string, seconds: number) => Promise<Result & { id?: string }>;
  orderVideos: (ids: string[]) => Promise<Result>;
  deleteVideo: (id: string) => Promise<Result>;
  /** Offres du jour en cours, tous spots confondus ; `undefined` si le serveur ne répond pas. */
  offers: () => Promise<Offer[] | undefined>;
  /** L'offre en cours de ce vendeur ; `null` : aucune. */
  myOffer: () => Promise<Offer | null | undefined>;
  publishOffer: (offer: { title: string; details: string; oldPrice: number | null; price: number | null; discount: number | null }, hours: number) => Promise<Result>;
  stopOffer: () => Promise<Result>;
  /** Messages de l'équipe (« Avertir ») pas encore lus ; liste vide si rien ou si le serveur ne répond pas. */
  notices: () => Promise<TeamNotice[]>;
  seenNotice: (id: string) => Promise<boolean>;
};

export type TeamNotice = { id: string; message: string; createdAt: number };

export type Reply = { reviewId: string; mine: boolean; reply: string };

/** Les avis d'exemple ont des identifiants qui n'existent pas sur le serveur. */
export const isServerId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

const isDishes = (x: unknown): x is Spot['dishes'] => Array.isArray(x) && x.every((d) => typeof d?.name === 'string' && Number.isFinite(d?.price));

/** Une ligne mal saisie dans le tableau de bord est ignorée au lieu de faire planter l'application. */
export function parseSpot(row: any): Spot | null {
  const texts = [row?.id, row?.name, row?.commune, row?.address];
  const numbers = [row?.latitude, row?.longitude, Number(row?.rating), Number(row?.reviews), row?.price_min, row?.price_max];
  const hours = row?.hours;
  const validHours = Array.isArray(hours) && hours.length === 7 && hours.every((h) => h === null || (Number.isFinite(h?.open) && Number.isFinite(h?.close)));
  if (!texts.every((t) => typeof t === 'string' && t) || !numbers.every((n) => Number.isFinite(n)) || !validHours) return null;
  if (!isSpotType(row.type) || !isDishes(row.dishes)) return null;
  return {
    id: row.id, name: row.name, type: row.type, commune: row.commune, address: row.address,
    latitude: row.latitude, longitude: row.longitude,
    rating: Number(row.rating), reviews: Number(row.reviews),
    priceMin: row.price_min, priceMax: row.price_max,
    dishes: row.dishes, menu: isDishes(row.menu) ? parseMenuItems(row.menu) : undefined, hours,
    delivery: row.delivery === true, takeaway: row.takeaway === true,
    equipments: Array.isArray(row.equipments) ? row.equipments : [],
    topRated: row.top_rated === true,
    phone: typeof row.phone === 'string' && row.phone.trim() ? row.phone : null,
    isTest: row.is_test === true,
  };
}

const daysSince = (date: string, now: number) => Math.max(0, Math.floor((now - Date.parse(date)) / 86400000)) || 0;

type Failure = { code?: string; message?: string };

export function dataMessage(error: Failure) {
  if (/PGRST20[25]|42P01|42883/.test(error.code ?? '')) return 'Cette partie n’est pas encore activée sur le serveur.';
  if (/Compte suspendu/.test(error.message ?? '')) return 'Ton compte est suspendu : tu ne peux plus rien publier. Écris à l’équipe depuis Aide et contact.';
  if (/Trop de signalements/.test(error.message ?? '')) return 'Trop de signalements envoyés. Réessaie plus tard.';
  if (/son propre spot/.test(error.message ?? '')) return 'Tu ne peux pas noter ton propre spot.';
  if (/Spot déjà en ligne/.test(error.message ?? '')) return 'Ton spot est déjà en ligne : il ne peut pas être modifié pour le moment.';
  if (/Spot pas encore en ligne/.test(error.message ?? '')) return 'Ton spot n’est pas en ligne pour le moment.';
  if (/Avis introuvable/.test(error.message ?? '')) return 'Cet avis n’est plus là.';
  if (/Trop de vidéos/.test(error.message ?? '')) return 'Tu as déjà 6 vidéos. Retires-en une avant d’en ajouter.';
  if (/Trop d’offres/.test(error.message ?? '')) return 'Tu as déjà publié 5 offres aujourd’hui. Reviens demain.';
  if (/Aucun spot/.test(error.message ?? '')) return 'Inscris d’abord ton spot.';
  if (/VIDEO_INVALIDE|mime type|maximum allowed size|Payload too large/i.test(error.message ?? '')) return 'Cette vidéo a été refusée par le serveur : trop longue, trop lourde ou format non accepté.';
  if (/Bucket not found/i.test(error.message ?? '')) return 'Cette partie n’est pas encore activée sur le serveur.';
  if (/Vidéo introuvable/.test(error.message ?? '')) return 'Cette vidéo n’est plus là.';
  if (/NUMERO_A_VERIFIER/.test(error.message ?? '')) return 'Pour inscrire ton spot, connecte-toi avec ton numéro WhatsApp : déconnecte-toi, puis « Connexion vendeur ».';
  if (/SPOT_INVALIDE/.test(error.message ?? '')) return 'Une information a été refusée par le serveur. Vérifie ta saisie.';
  if (/fetch|network/i.test(error.message ?? '')) return 'Pas de réponse du serveur. Vérifie ta connexion et réessaie.';
  return 'Ça n’a pas marché. Réessaie dans un instant.';
}

const ok: Result = { ok: true };
const fail = (error: Failure): Result => ({ ok: false, message: dataMessage(error) });

/** Aucune exception ne doit laisser un bouton bloqué. */
async function attempt<T>(fallback: (error: Failure) => T, work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    return fallback(error as Failure);
  }
}
const nothing = () => undefined;
const refused = () => false;

export function supabaseRemote(client: SupabaseClient): Remote {
  const userId = async () => (await client.auth.getSession()).data.session?.user.id;
  const columns = (draft: ReviewDraft, commune: string) => ({
    stars: draft.stars,
    taste: draft.criteria['Goût'], portion: draft.criteria.Portion, welcome: draft.criteria.Accueil, price: draft.criteria.Prix,
    body: draft.text.trim().slice(0, 500), commune,
  });
  const call = (name: string, args: object) =>
    attempt(fail, async () => {
      const { error } = await client.rpc(name, args);
      return error ? fail(error) : ok;
    });
  /** Absentes tant que le script de gestion n'est pas lancé : la liste des spots doit quand même s'afficher. */
  const closures = () =>
    attempt(() => new Map<string, string>(), async () => {
      const { data, error } = await client.rpc('spot_closures');
      return new Map<string, string>(error || !Array.isArray(data) ? [] : data.map((c: any) => [c.spot_id, c.closed_until]));
    });
  const store = videoStore(client);
  /** Une adresse par fichier, valable deux heures ; les fichiers illisibles sont ignorés. */
  const signed = (paths: string[]) => store.sign(paths);
  const listVideos = async () => {
    const { data, error } = await client.rpc('vendor_videos');
    return error || !Array.isArray(data) ? undefined : data.map(parseVideo).filter((v): v is VendorVideo => !!v);
  };
  /** Les fichiers sans fiche (envoi interrompu) compteraient dans la limite du dossier. */
  const removeOrphans = async (uid: string) => {
    const [files, known] = await Promise.all([store.list(uid), listVideos()]);
    if (!known || !files) return;
    const keep = new Set(known.map((v) => v.path));
    const orphans = files.map((name) => `${uid}/${name}`).filter((path) => !keep.has(path));
    if (orphans.length) await store.remove(orphans);
  };
  return {
    online: true,
    spots: () =>
      attempt(nothing, async () => {
        const [{ data, error }, closed] = await Promise.all([client.rpc('list_spots'), closures()]);
        if (error || !Array.isArray(data)) return undefined;
        return data.map(parseSpot).filter((s): s is Spot => !!s).map((s) => (closed.has(s.id) ? { ...s, closedUntil: closed.get(s.id) } : s));
      }),
    spotReviews: (spotId, now) =>
      attempt(nothing, async () => {
        const { data, error } = await client.rpc('spot_reviews', { p_spot: spotId });
        if (error || !Array.isArray(data)) return undefined;
        return data.map((r: any): Review => ({ id: r.id, authorId: r.author_id, author: r.author, commune: r.commune, daysAgo: daysSince(r.updated_at, now), stars: r.stars, text: r.body, useful: 0 }));
      }),
    myReviews: (owner) =>
      attempt(nothing, async () => {
        const id = await userId();
        if (!id) return undefined;
        const { data, error } = await client.from('reviews').select('spot_id, stars, taste, portion, welcome, price, body, updated_at').eq('user_id', id);
        if (error || !data) return undefined;
        return data.map((r): MyReview => {
          const notes = [r.taste, r.portion, r.welcome, r.price];
          return {
            spotId: r.spot_id, owner, stars: r.stars, text: r.body, updatedAt: Date.parse(r.updated_at) || 0,
            criteria: Object.fromEntries(CRITERIA_NAMES.map((name, i) => [name, notes[i]])) as MyReview['criteria'],
          };
        });
      }),
    saveReview: (draft, commune) =>
      attempt(fail, async () => {
        const id = await userId();
        if (!id) return fail({});
        // Modifier d'abord ; s'il n'y avait rien à modifier, publier.
        const updated = await client.from('reviews').update(columns(draft, commune)).eq('spot_id', draft.spotId).eq('user_id', id).select('id');
        if (updated.error) return fail(updated.error);
        if (updated.data?.length) return ok;
        const { error } = await client.from('reviews').insert({ spot_id: draft.spotId, ...columns(draft, commune) });
        return error ? fail(error) : ok;
      }),
    deleteReview: (spotId) =>
      attempt(fail, async () => {
        const id = await userId();
        if (!id) return fail({});
        const { data, error } = await client.from('reviews').delete().eq('spot_id', spotId).eq('user_id', id).select('id');
        if (error) return fail(error);
        // Aucune ligne effacée : l'avis a été masqué par la modération.
        return data?.length ? ok : { ok: false, message: 'Cet avis ne peut pas être supprimé pour le moment. Contacte le support.' };
      }),
    report: (spotId, reason, reviewId) =>
      attempt(fail, async () => {
        const { error } = await client.from('reports').insert({ spot_id: spotId, reason, review_id: reviewId && isServerId(reviewId) ? reviewId : null });
        return error ? fail(error) : ok;
      }),
    blocks: () =>
      attempt(nothing, async () => {
        const { data, error } = await client.from('blocks').select('blocked_id, name');
        return error || !data ? undefined : data.map((b) => ({ id: b.blocked_id, name: b.name }));
      }),
    block: (who) =>
      attempt(refused, async () => {
        const { error } = await client.from('blocks').insert({ blocked_id: who.id, name: who.name.slice(0, 30) });
        return !error || error.code === '23505'; // déjà bloqué
      }),
    unblock: (id) =>
      attempt(refused, async () => !(await client.from('blocks').delete().eq('blocked_id', id)).error),
    library: () =>
      attempt(nothing, async () => {
        const id = await userId();
        if (!id) return undefined;
        const { data, error } = await client.from('libraries').select('lists').eq('user_id', id).maybeSingle();
        if (error) return undefined;
        return data ? parseLists(data.lists) : null;
      }),
    saveLibrary: (lists) =>
      attempt(refused, async () => {
        const id = await userId();
        if (!id) return false;
        const updated = await client.from('libraries').update({ lists }).eq('user_id', id).select('user_id');
        if (updated.error) return false;
        if (updated.data?.length) return true;
        return !(await client.from('libraries').insert({ lists })).error;
      }),
    mySpot: () =>
      attempt(nothing, async () => {
        if (!(await userId())) return undefined;
        const { data, error } = await client.rpc('my_spot');
        if (error || !Array.isArray(data)) return undefined;
        if (!data.length) return null;
        // Le menu complet, pour qu'une correction le garde. Serveur pas encore à jour : menu inconnu, laissé tel quel.
        const menu = await client.rpc('my_spot_menu');
        return parseMySpot(menu.error ? data[0] : { ...data[0], menu: menu.data ?? null }) ?? undefined;
      }),
    submitSpot: (draft, adding) => call('submit_spot', { p: toPayload(draft, adding === true) }),
    mySpots: () =>
      attempt(nothing, async () => {
        if (!(await userId())) return undefined;
        const { data, error } = await client.rpc('my_spots');
        if (error || !Array.isArray(data)) return undefined;
        return data.map(parseSpotSummary).filter((x): x is SpotSummary => x !== null);
      }),
    switchSpot: (id) => call('vendor_switch_spot', { p_id: id }),
    replies: (spotId) =>
      attempt((): Reply[] => [], async () => {
        const { data, error } = await client.rpc('spot_replies', { p_spot: spotId });
        return error || !Array.isArray(data) ? [] : data.map((r: any) => ({ reviewId: r.review_id, mine: r.mine === true, reply: String(r.reply ?? '') }));
      }),
    myReplies: (spotIds) =>
      attempt(nothing, async () => {
        const all = await Promise.all(spotIds.map(async (spotId) => ({ spotId, ...(await client.rpc('spot_replies', { p_spot: spotId })) })));
        if (all.some((r) => r.error || !Array.isArray(r.data))) return undefined;
        return all.flatMap((r) => (r.data as any[]).filter((x) => x.mine === true && x.reply).map((x) => ({ spotId: r.spotId, reviewId: String(x.review_id) })));
      }),
    recordEvent: (spotId, kind) =>
      attempt(nothing, async () => {
        await client.rpc('record_event', { p_spot: spotId, p_kind: kind });
        return undefined;
      }),
    vendorSpace: () =>
      attempt(nothing, async () => {
        if (!(await userId())) return undefined;
        const { data, error } = await client.rpc('vendor_space');
        if (error) return undefined;
        return data ? (parseSpace(data) ?? undefined) : null;
      }),
    saveHours: (hours) => call('vendor_save_hours', { p_hours: hours }),
    closeSpot: (until) => call('vendor_close', { p_until: until }),
    saveMenu: (menu, star, min, max) => call('vendor_save_menu', { p_menu: menu, p_star: star, p_min: min, p_max: max }),
    savePhone: (digits) => call('vendor_save_phone', { p_phone: digits ? `+225${digits}` : '' }),
    requestIdentity: (identity) => call('vendor_request_identity', { p: identity }),
    replyToReview: (reviewId, text) => call('vendor_reply', { p_review: reviewId, p_text: text }),
    offers: () =>
      attempt(nothing, async () => {
        const { data, error } = await client.rpc('active_offers');
        if (error || !Array.isArray(data)) return undefined;
        return data.flatMap((row: any) => parseOffer(row) ?? []);
      }),
    myOffer: () =>
      attempt(nothing, async () => {
        if (!(await userId())) return undefined;
        const { data, error } = await client.rpc('vendor_my_offer');
        if (error || !Array.isArray(data)) return undefined;
        return data.length ? parseOffer({ ...data[0], spot_id: 'moi' }) : null;
      }),
    publishOffer: (offer, hours) =>
      call('vendor_offer_publish', { p_title: offer.title, p_details: offer.details, p_old_price: offer.oldPrice, p_price: offer.price, p_discount: offer.discount, p_hours: hours }),
    stopOffer: () => call('vendor_offer_stop', {}),
    media: (spotId) =>
      attempt((): Media[] => [], async () => {
        const { data, error } = await client.rpc('spot_media', { p_spot: spotId });
        if (error || !Array.isArray(data)) return [];
        const urls = await signed(data.map((v: any) => v.path));
        return data.flatMap((v: any) => (urls.has(v.path) ? [{ id: v.id, caption: String(v.caption ?? ''), duration: Number(v.duration) || 0, url: urls.get(v.path)! }] : []));
      }),
    videos: () => attempt(nothing, async () => ((await userId()) ? listVideos() : undefined)),
    videoUrl: (path) => attempt(nothing, async () => (await signed([path])).get(path) ?? undefined),
    uploadVideo: (video, caption, seconds) =>
      attempt(fail, async () => {
        const uid = await userId();
        if (!uid) return fail({});
        await removeOrphans(uid);
        const path = `${uid}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${video.mime === 'video/quicktime' ? 'mov' : 'mp4'}`;
        const bytes = await readVideo(video.uri);
        const sent = await store.upload(path, bytes, video.mime);
        if (sent) return fail(sent as any);
        const { data, error } = await client.rpc('vendor_add_video', { p_path: path, p_caption: caption, p_duration: seconds, p_size: bytes.byteLength });
        if (!error) return { ok: true as const, id: String(data) };
        await store.remove([path]);
        return fail(error);
      }),
    orderVideos: (ids) => call('vendor_order_videos', { p_ids: ids }),
    deleteVideo: (id) =>
      attempt(fail, async () => {
        const { data, error } = await client.rpc('vendor_delete_video', { p_id: id });
        if (error) return fail(error);
        // La fiche est retirée ; un fichier resté en place sera nettoyé au prochain envoi.
        await store.remove([String(data)]);
        return ok;
      }),
    notices: () =>
      attempt((): TeamNotice[] => [], async () => {
        if (!(await userId())) return [];
        const { data, error } = await client.rpc('my_notices');
        if (error || !Array.isArray(data)) return [];
        return data
          .filter((n: any) => typeof n?.id === 'string' && typeof n?.message === 'string' && n.message.trim())
          .map((n: any) => ({ id: n.id, message: n.message, createdAt: Date.parse(n.created_at) || 0 }));
      }),
    seenNotice: (id) =>
      attempt(() => false, async () => {
        const { error } = await client.rpc('seen_notice', { p_id: id });
        return !error;
      }),
  };
}

export const localRemote: Remote = {
  online: false,
  spots: async () => undefined,
  spotReviews: async () => [],
  myReviews: async () => undefined,
  saveReview: async () => ok,
  deleteReview: async () => ok,
  report: async () => ok,
  blocks: async () => undefined,
  block: async () => true,
  unblock: async () => true,
  library: async () => undefined,
  saveLibrary: async () => true,
  mySpot: async () => null,
  submitSpot: async () => ok,
  mySpots: async () => [],
  switchSpot: async () => ok,
  replies: async () => [],
  myReplies: async () => [],
  recordEvent: async () => {},
  vendorSpace: async () => null,
  saveHours: async () => ok,
  closeSpot: async () => ok,
  saveMenu: async () => ok,
  savePhone: async () => ok,
  requestIdentity: async () => ok,
  replyToReview: async () => ok,
  offers: async () => [],
  myOffer: async () => null,
  publishOffer: async () => ok,
  stopOffer: async () => ok,
  media: async () => [],
  videos: async () => [],
  videoUrl: async () => undefined,
  uploadVideo: async () => ok,
  orderVideos: async () => ok,
  deleteVideo: async () => ok,
  notices: async () => [],
  seenNotice: async () => true,
};
