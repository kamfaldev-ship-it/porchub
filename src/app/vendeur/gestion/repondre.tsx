import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { server } from '@/data/server';
import { MAX_REPLY, VendorReview } from '@/data/space';
import { useNow } from '@/state/useNow';
import { Btn } from '@/ui/Btn';
import { Chip } from '@/ui/Chip';
import { ReviewTarget } from '@/ui/ReviewTarget';
import { Field, Note, vendorText } from '@/ui/VendorStep';
import { pageText, useSend, VendorPage, vendorBack } from '@/ui/VendorPage';
import { VendorReviewCard } from '@/ui/VendorReviewCard';

const QUICK = [
  { label: 'Merci pour ton avis !', text: 'Merci pour ton avis !' },
  { label: 'On s’améliore', text: 'Merci pour la remarque, on s’améliore.' },
  { label: 'À bientôt', text: 'À bientôt !' },
];

export default function Repondre() {
  return <ReviewTarget>{(_, review) => <Reponse key={review.id} review={review} />}</ReviewTarget>;
}

/** Vendeur 19 · Réponse publique */
function Reponse({ review }: { review: VendorReview }) {
  const now = useNow();
  const [text, setText] = useState(review.reply);
  const { busy, error, setError, send } = useSend();
  const leave = () => vendorBack('/vendeur/gestion/avis');
  const edit = (value: string) => { setError(null); setText(value.slice(0, MAX_REPLY)); };
  const publish = () => {
    if (!text.trim()) return setError('Écris ta réponse.');
    void send(() => server().replyToReview(review.id, text.trim()), leave);
  };

  return (
    <VendorPage
      title="Répondre"
      subtitle={`Avis de ${review.author}`}
      onBack={leave}
      footer={
        <>
          {error && <Text accessibilityRole="alert" style={pageText.error}>{error}</Text>}
          <Btn label={busy ? 'Envoi…' : 'Publier la réponse'} block disabled={busy} onPress={publish} />
        </>
      }>
      <VendorReviewCard review={review} now={now} />
      <Field label="Ta réponse" placeholder="Réponds simplement et poliment." multiline maxLength={MAX_REPLY} value={text} onChangeText={edit} style={styles.area} hint={`${text.length} / ${MAX_REPLY}`} />
      <View style={vendorText.chips}>
        {QUICK.map((q) => (
          <Chip key={q.label} label={q.label} onPress={() => edit(text.trim() ? `${text.trim()} ${q.text}` : q.text)} />
        ))}
      </View>
      <Note icon="info">Ta réponse est publique. Elle apparaît sous l’avis, comme réponse de ton spot.</Note>
      {!!review.reply && <Btn label="Supprimer ma réponse" kind="danger" block disabled={busy} onPress={() => { void send(() => server().replyToReview(review.id, ''), leave); }} />}
    </VendorPage>
  );
}

const styles = StyleSheet.create({
  area: { minHeight: 110, paddingTop: 14, paddingBottom: 14, textAlignVertical: 'top' },
});
