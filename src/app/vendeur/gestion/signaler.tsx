import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { server } from '@/data/server';
import type { VendorReview, VendorSpace } from '@/data/space';
import { Btn } from '@/ui/Btn';
import { ReviewTarget } from '@/ui/ReviewTarget';
import { colors, fonts } from '@/ui/theme';
import { Note } from '@/ui/VendorStep';
import { Empty, pageText, VendorPage, vendorBack } from '@/ui/VendorPage';

/** `value` est le motif enregistré sur le serveur. */
const VENDOR_REASONS = [
  { label: 'Faux avis, cette personne n’est pas venue', value: 'Faux avis' },
  { label: 'Insultes ou propos choquants', value: 'Propos insultants' },
  { label: 'Informations fausses sur mon spot', value: 'Informations fausses sur mon spot' },
  { label: 'Autre raison', value: 'Autre problème' },
] as const;

export default function SignalerAvis() {
  return <ReviewTarget>{(space, review) => <Signalement key={review.id} space={space} review={review} />}</ReviewTarget>;
}

/** Vendeur 20 · Signalement d'un avis */
function Signalement({ space, review }: { space: VendorSpace; review: VendorReview }) {
  const [reason, setReason] = useState<string | null>(null);
  const [state, setState] = useState<'saisie' | 'envoi' | 'envoye'>('saisie');
  const [error, setError] = useState<string | null>(null);
  const sending = useRef(false);
  const leave = () => vendorBack('/vendeur/gestion/avis');
  const submit = async () => {
    if (!reason || sending.current) return;
    sending.current = true;
    setState('envoi');
    setError(null);
    const result = await server().report(space.spot.id, reason, review.id);
    sending.current = false;
    setState(result.ok ? 'envoye' : 'saisie');
    if (!result.ok) setError(result.message);
  };

  if (state === 'envoye')
    return (
      <VendorPage title="Signaler un avis" subtitle={`Avis de ${review.author}`} onBack={leave} footer={<Btn label="Retour aux avis" block onPress={leave} />}>
        <Empty mood="clin" title="Signalement envoyé" text="Merci. On va le regarder. L’avis reste visible pendant ce temps." />
      </VendorPage>
    );

  return (
    <VendorPage
      title="Signaler un avis"
      subtitle={`Avis de ${review.author}`}
      onBack={leave}
      footer={
        <>
          {error && <Text accessibilityRole="alert" style={pageText.error}>{error}</Text>}
          <Btn label={state === 'envoi' ? 'Envoi…' : 'Envoyer le signalement'} kind="dark" block disabled={!reason || state === 'envoi'} onPress={() => { void submit(); }} />
        </>
      }>
      <Text accessibilityRole="header" style={styles.question}>{'Pourquoi signaler cet avis ?'}</Text>
      <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
        {VENDOR_REASONS.map((r) => {
          const on = r.value === reason;
          return (
            <Pressable key={r.value} accessibilityRole="radio" accessibilityLabel={r.label} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => setReason(r.value)} style={[styles.option, on && styles.optionOn]}>
              <View style={[styles.radio, on && styles.radioOn]}>{on && <View style={styles.dot} />}</View>
              <Text style={styles.label}>{r.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Note icon="shield">Chaque signalement est regardé par notre équipe. L’avis reste visible pendant ce temps. Un avis négatif mais honnête n’est pas retiré.</Note>
    </VendorPage>
  );
}

const styles = StyleSheet.create({
  question: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32, color: colors.brun },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 18, borderWidth: 2, borderColor: colors.sable, backgroundColor: colors.blanc },
  optionOn: { borderColor: colors.orange },
  radio: { width: 22, height: 22, borderRadius: 99, borderWidth: 2, borderColor: '#B5A590', alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.orange },
  dot: { width: 10, height: 10, borderRadius: 99, backgroundColor: colors.orange },
  label: { flex: 1, fontFamily: fonts.textBold, fontSize: 15, color: colors.brun },
});
