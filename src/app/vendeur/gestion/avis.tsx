import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatRating } from '@/data/logic';
import { average, REVIEW_TABS, reviewsFor, ReviewTab, VendorSpace } from '@/data/space';
import { useNow } from '@/state/useNow';
import { Btn } from '@/ui/Btn';
import { Chip } from '@/ui/Chip';
import { colors, fonts } from '@/ui/theme';
import { Empty, pageText, SpaceGate, VendorPage } from '@/ui/VendorPage';
import { VendorReviewCard } from '@/ui/VendorReviewCard';

export default function MesAvisRecus() {
  return <SpaceGate>{(space) => <Liste space={space} />}</SpaceGate>;
}

/** Vendeur 18 · Avis */
function Liste({ space: { spot, reviews } }: { space: VendorSpace }) {
  const now = useNow();
  const [filter, setFilter] = useState<ReviewTab>('Tous');
  const shown = reviewsFor(reviews, filter);
  const waiting = reviewsFor(reviews, 'Sans réponse').length;

  return (
    <VendorPage title="Avis" subtitle={reviews.length ? `${reviews.length} avis · ${formatRating(average(reviews))} de moyenne` : undefined} tab="Avis">
      {reviews.length === 0 ? (
        <Empty mood="fourchette" title="Pas encore d’avis" text="Les avis de tes clients arrivent ici. Tu pourras leur répondre." />
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {REVIEW_TABS.map((t) => (
              <Chip key={t} label={t === 'Sans réponse' && waiting ? `${t} · ${waiting}` : t} on={t === filter} onPress={() => setFilter(t)} />
            ))}
          </ScrollView>
          {shown.map((r) => (
            <VendorReviewCard key={r.id} review={r} now={now} spotName={spot.name}>
              <View style={styles.actions}>
                <Btn
                  label={r.reply ? 'Modifier la réponse' : 'Répondre'}
                  icon="pencil"
                  size="sm"
                  kind={r.reply ? 'ghost' : 'primary'}
                  style={{ flex: 1 }}
                  onPress={() => router.push({ pathname: '/vendeur/gestion/repondre', params: { avis: r.id } })}
                />
                <Pressable accessibilityRole="button" accessibilityLabel={`Signaler l’avis de ${r.author}`} onPress={() => router.push({ pathname: '/vendeur/gestion/signaler', params: { avis: r.id } })} style={styles.flag}>
                  <Text style={styles.flagText}>Signaler</Text>
                </Pressable>
              </View>
            </VendorReviewCard>
          ))}
          {shown.length === 0 && <Text style={pageText.help}>Aucun avis avec ce filtre.</Text>}
        </>
      )}
    </VendorPage>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flag: { minHeight: 44, minWidth: 72, alignItems: 'center', justifyContent: 'center' },
  flagText: { fontFamily: fonts.textBold, fontSize: 14, color: colors.orangeFonce, textDecorationLine: 'underline' },
});
