import { SvgXml } from 'react-native-svg';
import { SYMBOLS } from './symbols.generated';
import { colors } from './theme';

export type IconName = Extract<keyof typeof SYMBOLS, `ic-${string}`> extends `ic-${infer N}` ? N : never;

type Props = { name: IconName; size?: number; color?: string; filled?: boolean };

export function Icon({ name, size = 22, color = colors.brun, filled = false }: Props) {
  const s = SYMBOLS[`ic-${name}`];
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${s.viewBox}" fill="${filled ? color : 'none'}" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${s.body}</svg>`;
  return <SvgXml xml={xml} width={size} height={size} />;
}
