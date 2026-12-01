import { useState } from 'react';
import { Text, View } from 'react-native';
import { server } from '@/data/server';
import { addDays, closedOn, frenchDay, isoDay, ManagedSpot } from '@/data/space';
import type { DayHours } from '@/data/spots';
import { useNow } from '@/state/useNow';
import { Btn } from '@/ui/Btn';
import { Chip } from '@/ui/Chip';
import { Sheet } from '@/ui/Sheet';
import { SheetHead, sheetText } from '@/ui/SheetHead';
import { pageText, SpaceGate, useSend, VendorPage, vendorBack } from '@/ui/VendorPage';
import { vendorText } from '@/ui/VendorStep';
import { WeekEditor } from '@/ui/WeekEditor';

export default function MesHoraires() {
  return <SpaceGate>{({ spot }) => <Horaires spot={spot} />}</SpaceGate>;
}

const CLOSURES = [
  { label: 'Aujourd’hui seulement', days: 1 },
  { label: 'Aujourd’hui et demain', days: 2 },
  { label: '3 jours', days: 3 },
  { label: '1 semaine', days: 7 },
  { label: '2 semaines', days: 14 },
] as const;

/** Vendeur 15 · Horaires */
function Horaires({ spot }: { spot: ManagedSpot }) {
  const [hours, setHours] = useState<DayHours[]>(spot.hours);
  const [closing, setClosing] = useState(false);
  const { busy, error, setError, send } = useSend();
  const today = isoDay(useNow());
  const closed = closedOn(spot.closedUntil, today);
  const leave = () => vendorBack('/vendeur/gestion/fiche');
  const submit = () => {
    if (hours.every((h) => !h)) return setError('Ouvre au moins un jour. Pour une pause, utilise la fermeture exceptionnelle.');
    void send(() => server().saveHours(hours), leave);
  };
  const close = (until: string | null) => {
    setClosing(false);
    void send(() => server().closeSpot(until));
  };

  return (
    <VendorPage
      title="Horaires"
      onBack={leave}
      footer={
        <>
          {error && <Text accessibilityRole="alert" style={pageText.error}>{error}</Text>}
          <Btn label={busy ? 'Envoi…' : 'Enregistrer'} block disabled={busy} onPress={submit} />
        </>
      }>
      <WeekEditor hours={hours} onChange={(next) => { setError(null); setHours(next); }} />
      {closed && <Text accessibilityRole="alert" style={pageText.error}>Fermeture exceptionnelle jusqu’au {frenchDay(spot.closedUntil!)} inclus.</Text>}
      <Btn label="Fermeture exceptionnelle" icon="clock" kind="outline" block disabled={busy} onPress={() => setClosing(true)} />

      {closing && (
        <Sheet visible onClose={() => setClosing(false)}>
          <SheetHead title="Fermeture exceptionnelle" onClose={() => setClosing(false)} />
          <Text style={sheetText.body}>Les clients verront « Fermé » pendant cette durée. C’est appliqué tout de suite.</Text>
          <View style={vendorText.chips}>
            {CLOSURES.map((c) => (
              <Chip key={c.days} label={c.label} on={spot.closedUntil === addDays(today, c.days - 1)} onPress={() => close(addDays(today, c.days - 1))} />
            ))}
          </View>
          {closed && <Btn label="Annuler la fermeture" kind="outline" block onPress={() => close(null)} />}
        </Sheet>
      )}
    </VendorPage>
  );
}
