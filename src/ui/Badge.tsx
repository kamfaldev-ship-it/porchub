import { StyleSheet, Text, View } from 'react-native';
import { PulseDot } from './motion';
import { fonts } from './theme';

export function StatusBadge({ open }: { open: boolean }) {
  return (
    <View style={[styles.badge, { backgroundColor: open ? '#E3F4E8' : '#F9E3DC' }]}>
      <PulseDot color={open ? '#2E9E5B' : '#B8402A'} live={open} />
      <Text style={{ fontFamily: fonts.textBold, fontSize: 13, color: open ? '#1F6E3F' : '#8E2F1D' }}>{open ? 'Ouvert' : 'Fermé'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 999, paddingVertical: 4, paddingHorizontal: 12 },
});
