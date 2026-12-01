import { formatPhone, phoneDigits } from '@/data/me';
import { MAX, SpotDraft } from '@/data/vendor';
import { useStep } from '@/state/useStep';
import { CommuneField } from '@/ui/CommuneField';
import { Field, VendorGate, VendorStep } from '@/ui/VendorStep';

export default function InfosVendeur() {
  return <VendorGate>{(draft) => <Infos draft={draft} />}</VendorGate>;
}

/** Vendeur 04 · Infos du spot */
function Infos({ draft }: { draft: SpotDraft }) {
  const { error, set, back, next } = useStep(draft, 'spot', '/vendeur');
  return (
    <VendorStep title="Ton spot" step={2} heading="Parle-nous de ton spot." onBack={back} error={error} action={{ label: 'Suivant', onPress: () => next('/vendeur/horaires') }}>
      <Field label="Nom du spot" placeholder="Par exemple : Chez Tantie Awa" maxLength={MAX.name} value={draft.name} onChangeText={(name) => set({ name })} />
      {/* Changer de commune oblige à replacer le spot sur la carte. */}
      <CommuneField value={draft.commune} onChange={(commune) => set({ commune, position: null })} />
      <Field label="Adresse" placeholder="Rue, quartier" maxLength={MAX.address} value={draft.address} onChangeText={(address) => set({ address })} />
      <Field label="Repère (facultatif)" placeholder="En face de la pharmacie" hint="Un point connu aide les clients à te trouver." maxLength={MAX.landmark} value={draft.landmark} onChangeText={(landmark) => set({ landmark })} />
      <Field
        label="Numéro pour les clients (facultatif)"
        placeholder="10 chiffres"
        hint="Visible par tout le monde sur ta fiche, pour les appels et WhatsApp."
        keyboardType="number-pad"
        maxLength={14}
        value={formatPhone(draft.phone)}
        onChangeText={(t) => set({ phone: phoneDigits(t) })}
      />
    </VendorStep>
  );
}
