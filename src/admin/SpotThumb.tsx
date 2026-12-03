import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { isSpotType } from '@/data/spots';
import { ACCESSORIES } from '@/ui/accessories';
import { A } from './ui';


/** Vignette d'un restaurant : l'accessoire de son type sur fond sable. */
export function SpotThumb({ type, size = 36 }: { type: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: 10, backgroundColor: A.soft, alignItems: 'center', justifyContent: 'center' }}>
      <SvgXml xml={`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">${ACCESSORIES[isSpotType(type) ? type : 'four']}</svg>`} width={size * 0.8} height={size * 0.8} />
    </View>
  );
}
