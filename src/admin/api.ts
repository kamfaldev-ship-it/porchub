/** Appels de la page d'administration. Chaque fonction du serveur revérifie le rôle de la personne connectée. */
import type { SupabaseClient } from '@supabase/supabase-js';

export type Role = 'admin' | 'moderator' | 'reader';
export const ROLE_NAMES: Record<Role, string> = { admin: 'Administrateur', moderator: 'Modérateur', reader: 'Lecture seule' };
const LEVEL: Record<Role, number> = { reader: 1, moderator: 2, admin: 3 };
export const can = (role: Role | undefined, min: Role) => !!role && LEVEL[role] >= LEVEL[min];

export type Todo = { spots: number; identities: number; videos: number; reviews: number; reports: number };
export type Alerts = { spots: boolean; videos: boolean; reports: boolean };
export type AdminMe = { id: string; role: Role; name: string; alerts: Alerts; todo: Todo };

export type SpotStatus = 'active' | 'pending' | 'refused' | 'suspended';
export type SpotRow = {
  id: string; name: string; type: string; commune: string; status: SpotStatus; is_test: boolean; owner_id: string | null;
  identity: boolean; videos: number; videos_pending: number; rating: number; reviews: number; views: number; created_at: string | null;
  /** Version envoyée par le vendeur : la validation n'accepte que celle-ci. */
  submitted_at: string | null;
};
export type Identity = { name: string; commune: string; address: string; landmark: string };
export type Video = { id: string; path: string; caption: string; duration: number; status: 'pending' | 'approved' | 'refused'; refusal: string; created_at: string };
export type Stat = { now: number; before: number };
export type SpotDetail = {
  id: string; name: string; type: string; commune: string; address: string; landmark: string; latitude: number; longitude: number;
  hours: ({ open: number; close: number } | null)[]; price_min: number; price_max: number; dishes: { name: string; price: number }[];
  status: SpotStatus; refusal: string; is_test: boolean; owner_id: string | null; owner_name: string; has_phone: boolean;
  pending_identity: Identity | null; admin_note: string; closed_until: string | null;
  submitted_at: string | null; published_at: string | null; suspended_at: string | null;
  rating: number; reviews: number; stats: Record<'view' | 'call' | 'route' | 'favorite', Stat>;
  videos: Video[]; log: { label: string; detail: string; at: string }[];
};
export type QueuedVideo = {
  id: string; spot_id: string; spot_name: string; commune: string; spot_status: SpotStatus;
  path: string; caption: string; duration: number; created_at: string; rank: number; size: number | null;
};
export type QueuedReview = {
  id: string; spot_id: string; spot_name: string; author_id: string; author: string; commune: string; author_since: string;
  author_reviews: number; stars: number; body: string; updated_at: string; reports: number; sensitive: boolean;
};
export type Report = {
  id: number; reason: string; created_at: string; spot_id: string; spot_name: string; reporter: string; reporter_vendor: boolean;
  review_id: string | null; review_text: string; review_author: string; review_stars: number | null; review_status: string | null;
};
export type UserRow = {
  id: string; name: string; phone: string; commune: string; created_at: string; last_seen: string | null;
  reviews: number; suspended: boolean; vendor: boolean; team: boolean;
};
export type UserDetail = {
  id: string; name: string; phone: string; commune: string; created_at: string; last_seen: string | null;
  suspended: boolean; suspension: string; team: Role | null; reviews: number; reviews_new: number; favorites: number;
  reports_received: number; spot: { id: string; name: string } | null; history: { label: string; at: string }[];
};
export type Dashboard = {
  days: number; spots: number; spots_new: number; active: number; active_new: number; users: number; users_new: number;
  users_active: number; videos: number; videos_new: number; reviews: number; reviews_new: number;
  contacts: number; contacts_before: number; views: number; views_before: number; todo: Todo;
  top: { id: string; name: string; views: number; calls: number }[];
  latest: { kind: 'spot' | 'user'; id: string; name: string; commune: string; at: string }[];
  series: { day: string; spots: number; users: number }[];
};
export type CommuneRow = { commune: string; spots: number; real: number; pending: number; views: number };
export type Settings = { refusal_reasons: string[]; video_criteria: string[]; sensitive_words: string[]; density_min: number };
export type Member = { id: string; name: string; role: Role; phone: string; last_seen: string | null };
export type SearchResult = {
  spots: { id: string; name: string; commune: string }[];
  users: { id: string; name: string }[];
  reviews: { id: string; author_id: string; author: string; spot_id: string; body: string }[];
};

const MESSAGES: Record<string, string> = {
  ADMIN_REFUSE: 'Ton rôle ne permet pas cette action.',
  MODIFIE: 'Le vendeur a modifié sa fiche pendant ton examen. Relis la nouvelle version avant de décider.',
  MOTIF: 'Écris un motif de quelques mots.',
  EQUIPE: 'Impossible sur un membre de l’équipe ni sur toi-même. Retire-le d’abord de l’équipe.',
  INCONNU: 'Aucun compte PorcHub avec ce numéro. La personne doit d’abord s’inscrire dans l’application.',
  NUMERO: 'Numéro invalide : 10 chiffres, par exemple 07 00 00 00 00.',
  SOI: 'Tu ne peux pas changer ton propre rôle.',
  ROLE: 'Rôle inconnu.',
  REGLAGE: 'Valeur refusée : chaque élément doit faire entre 2 et 60 caractères.',
  NOTE: 'Note trop longue (1 000 caractères au plus).',
};

export class AdminError extends Error {
  constructor(message: string, readonly code: string) {
    super(message);
  }
}

type Failure = { code?: string; message?: string; name?: string };

export function toAdminError(error: Failure): AdminError {
  const raw = error.message ?? '';
  const key = Object.keys(MESSAGES).find((k) => raw === k || raw.startsWith(`${k} `));
  if (key) return new AdminError(MESSAGES[key], key);
  if (/fetch|network|Failed to/i.test(raw) || error.name === 'TypeError') return new AdminError('Pas de réponse du serveur. Vérifie ta connexion et réessaie.', 'RESEAU');
  // Messages déjà écrits en français par le serveur (« Restaurant introuvable »…).
  if (error.code === 'P0001' && raw) return new AdminError(`${raw}.`, raw);
  return new AdminError('Ça n’a pas marché. Réessaie dans un instant.', error.code || 'INCONNUE');
}

export type AdminApi = ReturnType<typeof adminApi>;

export function adminApi(client: SupabaseClient) {
  async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
    let result;
    try {
      result = await client.rpc(name, args);
    } catch (error) {
      throw toAdminError(error as Failure);
    }
    if (result.error) throw toAdminError(result.error);
    return result.data as T;
  }
  const list = async <T>(name: string, args?: Record<string, unknown>) => {
    const data = await rpc<T[] | null>(name, args);
    return Array.isArray(data) ? data : [];
  };
  const bucket = () => client.storage.from('videos');

  return {
    me: () => rpc<AdminMe | null>('admin_me'),
    saveAlerts: (alerts: Alerts) => rpc<void>('admin_save_alerts', { p: alerts }),
    dashboard: (days: number) => rpc<Dashboard>('admin_dashboard', { p_days: days }),
    search: (q: string) => rpc<SearchResult>('admin_search', { p_q: q }),

    spots: () => list<SpotRow>('admin_spots'),
    spot: (id: string) => rpc<SpotDetail | null>('admin_spot', { p_id: id }),
    validateSpot: (id: string, seen: string | null) => rpc<void>('admin_validate_spot', { p_id: id, p_seen: seen }),
    refuseSpot: (id: string, reason: string) => rpc<void>('admin_refuse_spot', { p_id: id, p_reason: reason }),
    suspendSpot: (id: string, reason: string) => rpc<void>('admin_suspend_spot', { p_id: id, p_reason: reason }),
    decideIdentity: (id: string, seen: Identity, accept: boolean) => rpc<void>('admin_identity', { p_id: id, p_seen: seen, p_accept: accept }),
    saveNote: (id: string, text: string) => rpc<void>('admin_save_note', { p_id: id, p_text: text }),
    spotPhone: (id: string) => rpc<string>('admin_spot_phone', { p_id: id }),

    videos: () => list<QueuedVideo>('admin_videos'),
    decideVideo: (id: string, approve: boolean, reason = '') => rpc<void>('admin_video_decide', { p_id: id, p_approve: approve, p_reason: reason }),
    /** Retire la vidéo puis son fichier. */
    async deleteVideo(id: string) {
      const path = await rpc<string>('admin_delete_video', { p_id: id });
      await bucket().remove([path]).catch(() => {});
    },
    async videoUrl(path: string) {
      const { data } = await bucket().createSignedUrl(path, 600);
      return data?.signedUrl;
    },

    reviews: () => list<QueuedReview>('admin_reviews'),
    decideReview: (id: string, keep: boolean, reason = '') => rpc<void>('admin_review_decide', { p_id: id, p_keep: keep, p_reason: reason }),
    deleteReview: (id: string) => rpc<void>('admin_delete_review', { p_id: id }),

    reports: () => list<Report>('admin_reports'),
    decideReport: (id: number, action: 'remove' | 'warn' | 'reject', message = '') => rpc<void>('admin_report_decide', { p_id: id, p_action: action, p_message: message }),

    users: () => list<UserRow>('admin_users'),
    user: (id: string) => rpc<UserDetail | null>('admin_user', { p_id: id }),
    revealPhone: (id: string, reason: string) => rpc<string>('admin_reveal_phone', { p_id: id, p_reason: reason }),
    warn: (id: string, message: string) => rpc<void>('admin_warn', { p_id: id, p_message: message }),
    suspendUser: (id: string, reason: string) => rpc<void>('admin_suspend_user', { p_id: id, p_reason: reason }),
    unsuspendUser: (id: string) => rpc<void>('admin_unsuspend_user', { p_id: id }),
    /** Les fichiers vidéo ne partent pas avec le compte : on les retire d'abord. */
    async deleteUser(id: string) {
      const { data } = await bucket().list(id);
      if (data?.length) {
        const removed = await bucket().remove(data.map((f) => `${id}/${f.name}`));
        if (removed.error) throw toAdminError(removed.error);
      }
      await rpc<void>('admin_delete_user', { p_id: id });
    },

    communes: () => rpc<{ density_min: number; rows: CommuneRow[] }>('admin_communes'),
    settings: () => rpc<{ settings: Settings; team: Member[] }>('admin_settings_read'),
    saveSetting: <K extends keyof Settings>(key: K, value: Settings[K]) => rpc<void>('admin_save_setting', { p_key: key, p_value: value }),
    invite: (phone: string, role: Role) => rpc<void>('admin_invite', { p_phone: phone, p_role: role }),
    setRole: (id: string, role: Role | null) => rpc<void>('admin_set_role', { p_id: id, p_role: role }),
  };
}
