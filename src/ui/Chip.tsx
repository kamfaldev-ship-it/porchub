import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, fonts } from './theme';

export function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!on }}
      aria-selected={!!on}
      onPress={onPress}
      style={[styles.chip, on && styles.on]}>
      <Text style={[styles.label, on && { color: colors.creme }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { height: 44, paddingHorizontal: 18, justifyContent: 'center', borderRadius: 999, borderWidth: 2, borderColor: colors.sable, backgroundColor: colors.blanc },
  on: { backgroundColor: colors.brun, borderColor: colors.brun },
  label: { fontFamily: fonts.textBold, fontSize: 15, color: colors.brun },
});
