import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ago } from '@/data/details';
import { deleteReview, myReviews } from '@/data/me';
import { server } from '@/data/server';
import { useSpots } from '@/state/spots';
import { usePull } from '@/ui/usePull';
import { back, goTo } from '@/nav';
import { useMe } from '@/state/me';
import { useNow } from '@/state/useNow';
import { Btn } from '@/ui/Btn';
import { Mascot } from '@/ui/Mascot';
import { BackButton } from '@/ui/Onboarding';
import { Sheet } from '@/ui/Sheet';
import { SheetHead, sheetText } from '@/ui/SheetHead';
import { Stars } from '@/ui/Stars';
import { colors, fonts } from '@/ui/theme';

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** 19 · Mes avis */
export default function MesAvis() {
  const { me, apply, ready } = useMe();
  const now = useNow();
  const [doomed, setDoomed] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { spots, refresh } = useSpots();
  const pull = usePull(refresh);
  const closeDelete = () => { setDoomed(null); setFailure(null); };
  const remove = async (spotId: string) => {
    setBusy(true);
    setFailure(null);
    const result = await server().deleteReview(spotId);
    setBusy(false);
    if (!result.ok) return setFailure(result.message);
    apply((m) => deleteReview(m, spotId));
    void refresh();
    closeDelete();
  };
  const reviews = myReviews(me).flatMap((review) => {
    const spot = spots.find((s) => s.id === review.spotId);
    return spot ? [{ review, spot }] : [];
  });
  const doomedSpot = spots.find((s) => s.id === doomed);

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        <BackButton onPress={() => (router.canGoBack() ? router.back() : back('/profil'))} />
        <Text accessibilityRole="header" style={styles.title}>Mes avis · {reviews.length}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.body} refreshControl={<RefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} tintColor={colors.orange} />}>
        {reviews.map(({ review, spot }) => (
          <View key={spot.id} style={styles.card}>
            <View style={styles.line}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Voir ${spot.name}`} onPress={() => router.push({ pathname: '/spot/[id]', params: { id: spot.id } })} style={styles.spot}>
                <Text style={styles.name}>{spot.name}</Text>
              </Pressable>
              <Stars value={review.stars} size={15} />
            </View>
            <Text style={styles.muted}>{capital(ago(Math.max(0, Math.floor((now.getTime() - review.updatedAt) / 86400000))))} · {spot.commune}</Text>
            {!!review.text && <Text style={styles.text}>{review.text}</Text>}
            <View style={styles.actions}>
              <Btn label="Modifier" icon="pencil" kind="outline" size="sm" onPress={() => router.push({ pathname: '/spot/[id]/avis', params: { id: spot.id } })} />
              <Btn label="Supprimer" kind="danger" size="sm" onPress={() => setDoomed(spot.id)} />
            </View>
          </View>
        ))}
        {ready && reviews.length === 0 && (
          <View style={styles.empty}>
            <Mascot mood="clin" size={170} live />
            <Text style={styles.emptyTitle}>Pas encore d’avis.</Text>
            <Text style={styles.emptyText}>Choisis un spot et dis aux autres ce que tu en as pensé.</Text>
            <Btn label="Explorer la carte" icon="map" onPress={() => goTo('/accueil')} />
          </View>
        )}
      </ScrollView>

      {doomedSpot && (
        <Sheet visible onClose={closeDelete}>
          <SheetHead title="Supprimer cet avis ?" onClose={closeDelete} />
          <Text style={sheetText.body}>Ton avis sur {doomedSpot.name} sera effacé.</Text>
          {failure && <Text accessibilityRole="alert" style={styles.failure}>{failure}</Text>}
          <Btn label={busy ? 'Suppression…' : 'Supprimer l’avis'} kind="danger" block disabled={busy} onPress={() => { void remove(doomedSpot.id); }} />
          <Btn label="Garder mon avis" block onPress={closeDelete} />
        </Sheet>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.creme },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12 },
  title: { flex: 1, fontFamily: fonts.display, fontSize: 24, color: colors.brun },
  body: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 24, gap: 12, flexGrow: 1 },
  card: { backgroundColor: colors.blanc, borderRadius: 24, padding: 16, boxShadow: '0px 4px 14px rgba(58,26,20,0.08)' },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  // Zone à toucher de 44 px sans écarter la date sous le nom.
  spot: { flex: 1, minHeight: 44, justifyContent: 'center', marginVertical: -9 },
  name: { fontFamily: fonts.display, fontSize: 18, color: colors.brun },
  failure: { fontFamily: fonts.textBold, fontSize: 14, color: colors.rougeFonce },
  muted: { fontFamily: fonts.textSemi, fontSize: 13, color: colors.taupe },
  text: { fontFamily: fonts.text, fontSize: 15, lineHeight: 22, color: colors.brun, marginTop: 8 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 16 },
  emptyTitle: { fontFamily: fonts.display, fontSize: 26, color: colors.brun, textAlign: 'center' },
  emptyText: { fontFamily: fonts.text, fontSize: 16, lineHeight: 24, color: colors.brunDoux, textAlign: 'center' },
});
