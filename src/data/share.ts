import { TYPE_LABELS } from './logic';
import type { Spot } from './spots';

/** Page publique de PorcHub (téléchargement). Remplacée par une page par spot plus tard. */
export const SITE_URL = 'https://porchub.kamfal.workers.dev';

/** Message du menu de partage : le nom, ce que c'est, où, et le lien pour installer l'app. */
export function shareMessage(spot: Pick<Spot, 'name' | 'type' | 'commune'>) {
  const kind = TYPE_LABELS[spot.type]?.toLowerCase();
  const where = spot.commune ? ` à ${spot.commune}` : '';
  return `${spot.name}${kind ? `, ${kind}` : ''}${where} : à voir sur PorcHub.\n${SITE_URL}`;
}
