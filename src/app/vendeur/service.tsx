import { Text, View } from 'react-native';
import { SpotDraft, VENDOR_TYPES } from '@/data/vendor';
import { useStep } from '@/state/useStep';
import { Chip } from '@/ui/Chip';
import { Note, VendorGate, VendorStep, vendorText } from '@/ui/VendorStep';

export default function ServiceVendeur() {
  return <VendorGate>{(draft) => <Service draft={draft} />}</VendorGate>;
}

const WAYS = [
  { key: 'dineIn', label: 'Sur place' },
  { key: 'takeaway', label: 'À emporter' },
  { key: 'delivery', label: 'Livraison' },
] as const;

/** Vendeur 06 · Type de service */
function Service({ draft }: { draft: SpotDraft }) {
  const { error, set, back, next } = useStep(draft, 'service', '/vendeur/horaires');
  return (
    <VendorStep title="Ton service" step={4} heading="Tu es plutôt…" onBack={back} error={error} action={{ label: 'Suivant', onPress: () => next('/vendeur/prix') }}>
      <View style={vendorText.chips}>
        {VENDOR_TYPES.map((t) => (
          <Chip key={t.type} label={t.label} on={draft.type === t.type} onPress={() => set({ type: t.type })} />
        ))}
      </View>
      <Text accessibilityRole="header" style={vendorText.sub}>Comment sers-tu ?</Text>
      <View style={vendorText.chips}>
        {WAYS.map((w) => (
          <Chip key={w.key} label={w.label} on={draft[w.key]} onPress={() => set((d) => ({ ...d, [w.key]: !d[w.key] }))} />
        ))}
      </View>
      <Note icon="info">Un seul type, mais tu peux servir de plusieurs façons.</Note>
    </VendorStep>
  );
}
