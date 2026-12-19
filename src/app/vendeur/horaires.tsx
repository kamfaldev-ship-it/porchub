import type { SpotDraft } from '@/data/vendor';
import { useStep } from '@/state/useStep';
import { VendorGate, VendorStep } from '@/ui/VendorStep';
import { WeekEditor } from '@/ui/WeekEditor';

export default function HorairesVendeur() {
  return <VendorGate>{(draft) => <Horaires draft={draft} />}</VendorGate>;
}

/** Vendeur 05 · Horaires */
function Horaires({ draft }: { draft: SpotDraft }) {
  const { error, set, back, next } = useStep(draft, 'horaires', '/vendeur/menu-suite');
  return (
    <VendorStep title="Tes horaires" step={5} heading={'Quand es-tu ouvert\u00a0?'} onBack={back} error={error} action={{ label: 'Suivant', onPress: () => next('/vendeur/service') }}>
      <WeekEditor hours={draft.hours} onChange={(next) => set((d) => ({ ...d, hours: next(d.hours) }))} />
    </VendorStep>
  );
}
