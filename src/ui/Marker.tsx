import { Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import type { SpotType } from '@/data/spots';
import { Icon } from './Icon';
import { ACCESSORIES } from './accessories';
import { SYMBOLS } from './symbols.generated';
import { colors } from './theme';

type Props = { type: SpotType; closed?: boolean; star?: boolean; size?: number };

/** Mascotte-marqueur (portée de Marker.dc.html). Sourire : ouvert ; endormi : fermé. */
export function SpotMarker({ type, closed, star, size = 44 }: Props) {
  const head = closed ? '#D9C9B2' : colors.orangeClair;
  const base = SYMBOLS['pig-nohat'].body.replace(/currentColor/g, head);
  const hat = ACCESSORIES[type] ?? ACCESSORIES.four;
  const face = closed ? 'M62 106q10 10 20 0M118 106q10 10 20 0M94 168h12' : 'M62 108q10-13 20 0M118 108q10-13 20 0M88 166q12 10 24 0';
  const height = Math.round((size * 174) / 172);
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="14 4 172 174"><g stroke="#fff" stroke-width="14" stroke-linejoin="round">${base}${hat}</g>${base}${hat}<path d="${face}" fill="none" stroke="#3A1A14" stroke-width="8" stroke-linecap="round"/></svg>`;
  return (
    <View style={{ width: size, height }}>
      <SvgXml xml={xml} width={size} height={height} />
      {star && (
        <View style={{ position: 'absolute', right: -4, top: -2, width: size * 0.4, height: size * 0.4, borderRadius: 99, backgroundColor: '#F5B82E', borderWidth: 2, borderColor: colors.blanc, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="star" size={size * 0.22} filled />
        </View>
      )}
    </View>
  );
}

export function ClusterBubble({ count, size = 50 }: { count: number; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: 99, backgroundColor: colors.brun, borderWidth: size > 40 ? 4 : 3, borderColor: colors.blanc, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: 'Fredoka_600SemiBold', fontSize: size * 0.4, color: colors.creme }}>{count}</Text>
    </View>
  );
}
