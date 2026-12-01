/** Vidéos des spots. Le stockage (Supabase pour les essais) est caché derrière `Remote`, pour passer à R2 plus tard. */
import type { Notice } from './space';

export const MAX_VIDEOS = 6;
export const MIN_SECONDS = 5;
export const MAX_SECONDS = 30;
export const MAX_BYTES = 20 * 1024 * 1024;
export const MAX_CAPTION = 100;

export const QUALITIES = {
  econome: { label: 'Économe (réseau lent)', bitrate: 1_200_000 },
  standard: { label: 'Standard', bitrate: 2_500_000 },
} as const;
export type Quality = keyof typeof QUALITIES;

export type VideoStatus = 'pending' | 'approved' | 'refused';
export type VendorVideo = { id: string; path: string; caption: string; duration: number; status: VideoStatus; refusal: string; createdAt: number; reviewedAt: number };
/** Vidéo publiée, avec une adresse de lecture temporaire. */
export type Media = { id: string; caption: string; duration: number; url: string };

/** Vidéo choisie ou filmée, pas encore envoyée. */
export type LocalVideo = {
  uri: string;
  mime: string;
  /** `null` : le téléphone ne l'a pas indiquée ; le lecteur la donnera. */
  seconds: number | null;
  /** En octets ; `null` : inconnue. */
  size: number | null;
  source: 'camera' | 'import';
};

export const STATUS_LABELS: Record<VideoStatus, string> = { pending: 'En validation', approved: 'Publiée', refused: 'Refusée' };

const text = (x: unknown) => (typeof x === 'string' ? x : '');
export function parseVideo(row: any): VendorVideo | null {
  if (!text(row?.id) || !text(row?.path) || !(row.status in STATUS_LABELS)) return null;
  return {
    id: row.id, path: row.path, caption: text(row.caption), duration: Number(row.duration) || 0, status: row.status,
    refusal: text(row.refusal), createdAt: Date.parse(text(row.created_at)) || 0, reviewedAt: Date.parse(text(row.reviewed_at)) || 0,
  };
}

export const mimeOf = (uri: string, given?: string | null) => (given === 'video/quicktime' || given === 'video/mp4' ? given : /\.mov$/i.test(uri) ? 'video/quicktime' : 'video/mp4');

export const megabytes = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`;

/** Estimation sur un réseau lent (environ 1 Mbit/s en envoi). */
export const uploadSeconds = (bytes: number) => Math.max(1, Math.round((bytes * 8) / 1_000_000));

export const durationLabel = (seconds: number) => `0:${String(Math.max(0, Math.round(seconds))).padStart(2, '0')}`;

/** Ce qui empêche l'envoi, ou `null`. `seconds` est la durée connue (arrondie). */
export function videoError(seconds: number | null, size: number | null, mime: string) {
  if (mime !== 'video/mp4' && mime !== 'video/quicktime') return 'Ce format n’est pas accepté. Choisis une vidéo MP4 ou MOV.';
  if (seconds !== null && seconds < MIN_SECONDS) return `Ta vidéo est trop courte : ${MIN_SECONDS} secondes au minimum.`;
  if (seconds !== null && seconds > MAX_SECONDS) return `Ta vidéo est trop longue : ${MAX_SECONDS} secondes au maximum.`;
  if (size !== null && size > MAX_BYTES) return `Ta vidéo est trop lourde (${megabytes(size)}). Le maximum est de ${megabytes(MAX_BYTES)}.`;
  return null;
}

export const activeVideos = (videos: VendorVideo[]) => videos.filter((v) => v.status !== 'refused').length;

export const move = <T,>(list: T[], from: number, to: number) => {
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

export const videoNotices = (videos: VendorVideo[]): Notice[] =>
  videos
    .filter((v) => v.status !== 'pending' && v.reviewedAt)
    .map((v) => ({ id: `video-${v.id}-${v.status}`, icon: v.status === 'approved' ? 'check' : 'info', text: v.status === 'approved' ? 'Ta vidéo est publiée' : 'Une vidéo n’est pas passée', at: v.reviewedAt, videoId: v.id }));
