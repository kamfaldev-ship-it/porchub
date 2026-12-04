import { Pressable, StyleSheet, View } from 'react-native';
import { Icon } from './Icon';
import { haptic, Pop } from './motion';
import { colors } from './theme';

type Props = { label: string; value: number; onChange: (v: number) => void; size?: number; width?: number };

/** Note à toucher, de 1 à 5 étoiles. Retoucher la même étoile ne l'efface pas. */
export function StarsInput({ label, value, onChange, size = 26, width = 44 }: Props) {
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable
          key={n}
          accessibilityRole="button"
          accessibilityLabel={`${label} : ${n} sur 5`}
          accessibilityState={{ selected: n === value }}
          aria-selected={n === value}
          onPress={() => {
            haptic.tap();
            onChange(n);
          }}
          style={[styles.star, { width }]}>
          <Pop trigger={n <= value}>
            <Icon name="star" size={size} filled color={n <= value ? '#F5B82E' : colors.sable} />
          </Pop>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  star: { height: 48, alignItems: 'center', justifyContent: 'center' },
});
