import { Pressable, StyleSheet, View } from 'react-native';
import { Icon } from './Icon';
import { colors } from './theme';

/** Bouton des filtres avancés ; la pastille orange signale des filtres actifs. */
export function FilterButton({ active, size = 52, onPress }: { active: boolean; size?: number; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={active ? 'Filtres (actifs)' : 'Filtres'} onPress={onPress} style={[styles.button, { width: size, height: size }]}>
      <Icon name="sliders" color={colors.creme} />
      {active && <View testID="filtres-actifs" style={styles.dot} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { borderRadius: 99, backgroundColor: colors.brun, alignItems: 'center', justifyContent: 'center', boxShadow: '0px 6px 18px rgba(58,26,20,0.2)' },
  dot: { position: 'absolute', right: 0, top: 0, width: 14, height: 14, borderRadius: 99, backgroundColor: colors.orange, borderWidth: 2, borderColor: colors.creme },
});
