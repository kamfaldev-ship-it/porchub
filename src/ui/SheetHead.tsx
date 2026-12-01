import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from './Icon';
import { colors, fonts } from './theme';

export function SheetHead({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <View style={styles.head}>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Fermer" onPress={onClose} style={styles.close}>
        <Icon name="x" size={20} />
      </Pressable>
    </View>
  );
}

export const sheetText = StyleSheet.create({
  body: { fontFamily: fonts.textSemi, fontSize: 16, lineHeight: 23, color: colors.brunDoux },
});

const styles = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  title: { flex: 1, fontFamily: fonts.display, fontSize: 24, color: colors.brun },
  close: { width: 44, height: 44, borderRadius: 99, backgroundColor: colors.blanc, alignItems: 'center', justifyContent: 'center' },
});
