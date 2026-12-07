/**
 * Recherche d'un repère (« mairie », « marché de Cocody »…) pour placer un spot : service Photon (données OpenStreetMap),
 * limité au grand Abidjan. Seul le texte tapé part, rien d'autre (ni compte, ni position).
 */
import { LatLng } from '@/data/logic';
import { inAbidjan } from '@/data/vendor';

export type Place = { id: string; name: string; detail: string; position: LatLng };

const URL = 'https://photon.komoot.io/api/';
const BOX = '-4.25,5.15,-3.75,5.55'; // mêmes limites que inAbidjan : ouest, sud, est, nord
export const MIN_QUERY = 3;

type Feature = { geometry?: { coordinates?: unknown }; properties?: Record<string, unknown> };
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** Lecture prudente de la réponse : un résultat abîmé ou hors d'Abidjan est écarté. */
export function parsePlaces(raw: unknown): Place[] {
  const features = (raw as { features?: Feature[] } | null)?.features;
  if (!Array.isArray(features)) return [];
  const seen = new Set<string>();
  const out: Place[] = [];
  for (const f of features) {
    const c = f?.geometry?.coordinates;
    if (!Array.isArray(c) || typeof c[0] !== 'number' || typeof c[1] !== 'number') continue;
    const position = { latitude: c[1], longitude: c[0] };
    const p = f.properties ?? {};
    const name = text(p.name) || text(p.street);
    if (!name || !inAbidjan(position)) continue;
    const detail = [text(p.street) !== name ? text(p.street) : '', text(p.district) || text(p.suburb), text(p.city)].filter(Boolean).join(', ');
    const id = `${name}|${position.latitude.toFixed(4)}|${position.longitude.toFixed(4)}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name, detail, position });
  }
  return out.slice(0, 6);
}

/** Les résultats les plus proches de `near` passent en premier. */
export async function searchPlaces(query: string, near: LatLng, signal?: AbortSignal): Promise<Place[] | null> {
  const q = query.trim();
  if (q.length < MIN_QUERY) return [];
  try {
    const params = `q=${encodeURIComponent(q)}&limit=8&lang=fr&bbox=${BOX}&lat=${near.latitude}&lon=${near.longitude}`;
    const res = await fetch(`${URL}?${params}`, { signal });
    if (!res.ok) return null;
    return parsePlaces(await res.json());
  } catch {
    return null; // pas de réseau, ou recherche annulée
  }
}
