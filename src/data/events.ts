/** Statistiques du vendeur : un compteur anonyme, une fois par spot et par ouverture de l'application. */
import { server } from './server';
import type { EventKind } from './space';
import type { Spot } from './spots';

const sent = new Set<string>();

export function track(spot: Spot, kind: EventKind) {
  // Les spots d'essai n'ont pas de vendeur.
  if (spot.isTest !== false) return;
  const key = `${spot.id}:${kind}`;
  if (sent.has(key)) return;
  sent.add(key);
  void server().recordEvent(spot.id, kind);
}

export const resetTracking = () => sent.clear();
