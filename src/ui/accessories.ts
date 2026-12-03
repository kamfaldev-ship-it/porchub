import type { SpotType } from '@/data/spots';
import { SYMBOLS } from './symbols.generated';

/**
 * Accessoire posé sur la tête du cochon, un par catégorie (repère 0 0 200 200).
 * Restaurant, grill et boucherie viennent des maquettes ; lounge et traiteur ont été dessinés pour la gamme premium.
 */
export const ACCESSORIES: Record<SpotType, string> = {
  four: SYMBOLS['acc-four'].body,
  grill: SYMBOLS['acc-braise'].body,
  boucher: SYMBOLS['acc-boucher'].body,
  // Chapeau haut-de-forme brun à ruban doré.
  lounge:
    '<path d="M70 78 L74 28 Q100 22 126 28 L130 78Z" fill="#3A1A14"/><rect x="72" y="60" width="56" height="10" fill="#F5B82E"/><ellipse cx="100" cy="80" rx="52" ry="10" fill="#3A1A14"/>',
  // Cloche de service dorée sur son plateau.
  traiteur:
    '<path d="M58 78 C58 40 142 40 142 78Z" fill="#F5B82E" stroke="#C9921A" stroke-width="3"/><circle cx="100" cy="37" r="8" fill="#C9921A"/><path d="M76 60 Q81 50 92 47" stroke="#FBF7EF" stroke-width="5" fill="none" stroke-linecap="round"/><rect x="48" y="76" width="104" height="9" rx="4.5" fill="#3A1A14"/>',
};
