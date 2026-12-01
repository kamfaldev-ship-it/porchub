import { Pressable, StyleSheet, View } from 'react-native';
import { colors } from './theme';

/** Interrupteur de la maquette, identique sur iOS et Android. */
export function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (next: boolean) => void }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value }} aria-checked={value} onPress={() => onChange(!value)} style={styles.touch}>
      <View style={[styles.track, value && styles.on]}>
        <View style={[styles.thumb, value ? { right: 4 } : { left: 4 }]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  touch: { width: 56, height: 44, justifyContent: 'center' },
  track: { width: 56, height: 32, borderRadius: 99, backgroundColor: '#B5A590' },
  on: { backgroundColor: '#2E9E5B' },
  thumb: { position: 'absolute', top: 4, width: 24, height: 24, borderRadius: 99, backgroundColor: colors.blanc },
});
