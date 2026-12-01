import { View } from 'react-native';
import { Icon } from './Icon';
import { colors } from './theme';

export function Stars({ value, size = 18 }: { value: number; size?: number }) {
  return (
    <View accessible accessibilityLabel={`${Math.round(value)} étoiles sur 5`} style={{ flexDirection: 'row', gap: 2 }}>
      {[0, 1, 2, 3, 4].map((i) => (
        <Icon key={i} name="star" size={size} filled color={i < Math.round(value) ? '#F5B82E' : colors.sable} />
      ))}
    </View>
  );
}
