import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { SpotType } from '@/data/spots';
import { Icon } from '@/ui/Icon';
import { ClusterBubble, SpotMarker } from '@/ui/Marker';
import { Sheet } from '@/ui/Sheet';
import { colors, fonts } from '@/ui/theme';

const TYPES: [SpotType, string][] = [['four', 'Porc au four, restaurant'], ['maquis', 'Maquis'], ['braise', 'Porc braisé'], ['rue', 'Vendeur de rue'], ['boucher', 'Boucherie']];

/** 05b · Légende de la carte */
export function Legend({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={styles.title}>Légende de la carte</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Fermer" onPress={onClose} style={styles.close}>
          <Icon name="x" size={20} />
        </Pressable>
      </View>
      <Text style={styles.kicker}>Chaque mascotte = un type de spot</Text>
      <View style={styles.grid}>
        {TYPES.map(([type, label]) => (
          <View key={type} style={styles.card}>
            <SpotMarker type={type} />
            <Text style={styles.cardText}>{label}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.kicker}>{"L'expression et les détails"}</Text>
      <View style={{ gap: 8 }}>
        <Row icon={<SpotMarker type="maquis" size={34} />} label="Sourire : ouvert maintenant" />
        <Row icon={<SpotMarker type="maquis" size={34} closed />} label="Endormi : fermé" />
        <Row icon={<SpotMarker type="maquis" size={34} star />} label="Étoile dorée : parmi les mieux notés" />
        <Row icon={<ClusterBubble count={12} size={34} />} label="Rond brun : 12 spots regroupés, touche pour zoomer" />
      </View>
    </Sheet>
  );
}

const Row = ({ icon, label }: { icon: React.ReactNode; label: string }) => (
  <View style={styles.row}>
    {icon}
    <Text style={styles.rowText}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontFamily: fonts.display, fontSize: 24, color: colors.brun },
  close: { width: 44, height: 44, borderRadius: 99, backgroundColor: colors.blanc, alignItems: 'center', justifyContent: 'center' },
  kicker: { fontFamily: fonts.textBold, fontSize: 13, color: colors.taupe, letterSpacing: 0.8, textTransform: 'uppercase' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: { width: '48%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.blanc, borderRadius: 20, paddingVertical: 8, paddingHorizontal: 12, boxShadow: '0px 4px 14px rgba(58,26,20,0.08)' },
  cardText: { flex: 1, fontFamily: fonts.textBold, fontSize: 14, lineHeight: 17, color: colors.brun },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowText: { flex: 1, fontFamily: fonts.textSemi, fontSize: 15, color: colors.brun },
});
