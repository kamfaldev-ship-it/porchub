import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { FACES } from './faces.generated';
import { SYMBOLS } from './symbols.generated';

export type Mood = keyof typeof FACES;

/** La mascotte reste immobile. `live` est gardé pour les écrans existants, sans effet. */
export function Mascot({ mood = 'content', size = 120 }: { mood?: Mood; size?: number; live?: boolean }) {
  const shape: string = SYMBOLS['pig-shape'].body;
  // Contour blanc « sticker » : même forme dessinée dessous, avec un trait épais.
  const outline = `<g stroke="#fff" stroke-width="12" stroke-linejoin="round">${shape}</g>`;
  // Ombre portée dessinée dans le SVG : même rendu sur iOS, Android et web.
  const silhouette = shape.replace(/(fill|stroke)="#[0-9A-Fa-f]+"/g, '$1="#3A1A14"');
  const shadow = `<g transform="translate(0 6)" opacity=".13" fill="#3A1A14" stroke="#3A1A14" stroke-width="14" stroke-linejoin="round">${silhouette}</g>`;
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">${shadow}${outline}${shape}${FACES[mood]}</svg>`;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <SvgXml xml={xml} width={size} height={size} />
    </View>
  );
}
