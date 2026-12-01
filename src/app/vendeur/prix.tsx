import { StyleSheet, Text, View } from 'react-native';
import { formatPrice } from '@/data/logic';
import { digits, MAX, PRICE_PRESETS, SpotDraft } from '@/data/vendor';
import { useStep } from '@/state/useStep';
import { Chip } from '@/ui/Chip';
import { Field, VendorGate, VendorStep, vendorText } from '@/ui/VendorStep';

export default function PrixVendeur() {
  return <VendorGate>{(draft) => <Prix draft={draft} />}</VendorGate>;
}

const shown = (t: string) => (t ? formatPrice(Number(t)) : '');

/** Vendeur 07 · Fourchette de prix */
function Prix({ draft }: { draft: SpotDraft }) {
  const { error, set, back, next } = useStep(draft, 'prix', '/vendeur/service');
  return (
    <VendorStep title="Tes prix" step={5} heading="Ta fourchette de prix." onBack={back} error={error} action={{ label: 'Suivant', onPress: () => next('/vendeur/position') }}>
      <Text style={vendorText.body}>Pour qu’on sache à quoi s’attendre avant de venir.</Text>
      <View style={styles.row}>
        <View style={styles.half}>
          <Field label="De (en F)" placeholder="1 500" keyboardType="number-pad" maxLength={7} value={shown(draft.priceMin)} onChangeText={(t) => set({ priceMin: digits(t) })} />
        </View>
        <View style={styles.half}>
          <Field label="À (en F)" placeholder="6 000" keyboardType="number-pad" maxLength={7} value={shown(draft.priceMax)} onChangeText={(t) => set({ priceMax: digits(t) })} />
        </View>
      </View>
      <View style={vendorText.chips}>
        {PRICE_PRESETS.map((p) => (
          <Chip key={p.label} label={p.label} on={draft.priceMin === String(p.min) && draft.priceMax === String(p.max)} onPress={() => set({ priceMin: String(p.min), priceMax: String(p.max) })} />
        ))}
      </View>
      <Text accessibilityRole="header" style={vendorText.sub}>Plat phare (facultatif)</Text>
      <Field label="Nom du plat" placeholder="Porc braisé" maxLength={MAX.dish} value={draft.dishName} onChangeText={(dishName) => set({ dishName })} />
      <Field label="Prix du plat (en F)" placeholder="3 500" keyboardType="number-pad" maxLength={7} value={shown(draft.dishPrice)} onChangeText={(t) => set({ dishPrice: digits(t) })} />
    </VendorStep>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  half: { flex: 1, minWidth: 0 },
});
