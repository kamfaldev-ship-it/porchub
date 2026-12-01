/**
 * Alertes sur le téléphone : ce qui est nouveau depuis la dernière vérification.
 * L'application les calcule elle-même tant qu'elle est ouverte ; aucun serveur n'envoie rien.
 */
import type { VendorReview } from './space';
import type { MySpot } from './vendor';
import type { VendorVideo } from './videos';

export type MyReply = { spotId: string; reviewId: string };

/** `undefined` : pas lu (panne, ou sans objet) ; on ne touche alors pas à la mémoire. */
export type Snapshot = {
  /** `null` : ce compte n'a pas de spot. */
  spot?: MySpot | null;
  videos?: VendorVideo[];
  reviews?: VendorReview[];
  replies?: (MyReply & { spotName: string })[];
};

const CATEGORIES = ['spot', 'videos', 'reviews', 'replies'] as const;
type Category = (typeof CATEGORIES)[number];

/** Les événements déjà connus. Une catégorie absente n'a encore jamais été lue. */
export type Memory = Partial<Record<Category, string[]>>;

export type AlertTarget = { kind: 'spot' | 'video' | 'reviews' | 'reply' | 'summary'; id: string };
export type Alert = { title: string; body: string; target: AlertTarget };
type Event = Alert & { key: string };

const MAX_KNOWN = 500;
/** Au-delà, une seule alerte résume tout. */
export const MAX_SEPARATE = 3;

const events: { [C in Category]: (data: NonNullable<Snapshot[C]> | null) => Event[] } = {
  spot: (spot) => {
    if (!spot) return [];
    const target: AlertTarget = { kind: 'spot', id: spot.id };
    if (spot.published) return [{ key: `en-ligne-${spot.id}`, title: 'Ton spot est en ligne', body: 'Les clients le voient sur la carte.', target }];
    if (spot.refusal) return [{ key: `refus-${spot.id}-${spot.refusal}`, title: 'Ton spot est à corriger', body: spot.refusal, target }];
    return [];
  },
  videos: (videos) =>
    (videos ?? [])
      .filter((v) => v.status !== 'pending')
      .map((v) => ({
        key: `${v.id}-${v.status}`,
        title: v.status === 'approved' ? 'Ta vidéo est publiée' : 'Une vidéo n’est pas passée',
        body: v.status === 'approved' ? v.caption || 'Elle est prête sur ta fiche.' : v.refusal || 'Ouvre-la pour en savoir plus.',
        target: { kind: 'video', id: v.id },
      })),
  reviews: (reviews) =>
    (reviews ?? []).map((r) => ({
      key: r.id,
      title: `Nouvel avis ${r.stars} ${r.stars > 1 ? 'étoiles' : 'étoile'}`,
      body: r.text ? `${r.author} : ${r.text.slice(0, 120)}` : `De ${r.author}`,
      target: { kind: 'reviews', id: r.id },
    })),
  replies: (replies) =>
    (replies ?? []).map((r) => ({ key: r.reviewId, title: 'Réponse à ton avis', body: `${r.spotName} t’a répondu.`, target: { kind: 'reply', id: r.spotId } })),
};

/** La première lecture d'une catégorie est retenue sans alerte : on n'annonce pas le passé. */
export function newAlerts(memory: Memory, snapshot: Snapshot): { memory: Memory; alerts: Alert[] } {
  const next: Memory = { ...memory };
  const fresh: Event[] = [];
  for (const category of CATEGORIES) {
    const data = snapshot[category];
    if (data === undefined) continue;
    const current = (events[category] as (d: unknown) => Event[])(data);
    const known = memory[category];
    if (known) fresh.push(...current.filter((e) => !known.includes(e.key)));
    const keys = current.map((e) => e.key);
    // Le spot n'a qu'un état à la fois : s'il redevient en ligne plus tard, on l'annonce de nouveau.
    next[category] = category === 'spot' ? keys : [...new Set([...(known ?? []), ...keys])].slice(-MAX_KNOWN);
  }
  const alerts: Alert[] =
    fresh.length > MAX_SEPARATE
      ? [{ title: `${fresh.length} nouveautés`, body: 'Ouvre l’application pour les voir.', target: { kind: 'summary', id: '' } }]
      : fresh.map(({ title, body, target }) => ({ title, body, target }));
  return { memory: next, alerts };
}

/** Ce qui vient d'une alerte touchée est revérifié avant de choisir l'écran. */
export function parseTarget(raw: unknown): AlertTarget | null {
  const t = raw as Partial<AlertTarget> | null | undefined;
  const kinds: AlertTarget['kind'][] = ['spot', 'video', 'reviews', 'reply', 'summary'];
  return t && kinds.includes(t.kind!) && typeof t.id === 'string' && /^[\w-]{0,80}$/.test(t.id) ? { kind: t.kind!, id: t.id } : null;
}

export function parseSettings(raw: string | null): { on: boolean; memory: Memory } {
  try {
    const p = JSON.parse(raw ?? 'null');
    const memory: Memory = {};
    for (const c of CATEGORIES) if (Array.isArray(p?.memory?.[c])) memory[c] = p.memory[c].filter((k: unknown) => typeof k === 'string');
    return { on: p?.on === true, memory };
  } catch {
    return { on: false, memory: {} };
  }
}
