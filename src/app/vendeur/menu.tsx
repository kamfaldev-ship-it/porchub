import { Text } from 'react-native';
import { formatPrice } from '@/data/logic';
import { digits, MAX, SpotDraft } from '@/data/vendor';
import { useStep } from '@/state/useStep';
import { Field, Note, VendorGate, VendorStep, vendorText } from '@/ui/VendorStep';

export default function PlatVendeur() {
  return <VendorGate>{(draft) => <Plat draft={draft} />}</VendorGate>;
}

const shown = (t: string) => (t ? formatPrice(Number(t)) : '');

/** Vendeur 04 bis · Plat principal : obligatoire, c'est le plat phare de la fiche. */
function Plat({ draft }: { draft: SpotDraft }) {
  const { error, set, back, next } = useStep(draft, 'menu', '/vendeur/spot');
  return (
    <VendorStep title="Ton menu" step={3} heading="Ton plat principal." onBack={back} error={error} action={{ label: 'Suivant', onPress: () => next('/vendeur/menu-suite') }}>
      <Text style={vendorText.body}>Le plat que les clients viennent manger chez toi. Il s’affiche en premier sur ta fiche.</Text>
      <Field label="Nom du plat" placeholder="Porc braisé" maxLength={MAX.dish} value={draft.dishName} onChangeText={(dishName) => set({ dishName })} />
      <Field label="Prix du plat (en F)" placeholder="3 500" keyboardType="number-pad" maxLength={7} value={shown(draft.dishPrice)} onChangeText={(t) => set({ dishPrice: digits(t) })} />
      <Note icon="star">À l’étape suivante, tu peux ajouter tes accompagnements, tes boissons et tes autres plats, ou passer.</Note>
    </VendorStep>
  );
}
