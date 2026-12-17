import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatPrice, formatRating } from '@/data/logic';
import { average, dailyViews, EventKind, isoDay, newThisWeek, notices, Period, PERIODS, periodTotal, unreadCount, VendorSpace } from '@/data/space';
import { videoNotices } from '@/data/videos';
import { goTo } from '@/nav';
import { useSpaceState } from '@/state/space';
import { useMySpots } from '@/state/useMySpots';
import { useNow } from '@/state/useNow';
import { Icon, IconName } from '@/ui/Icon';
import { Stars } from '@/ui/Stars';
import { colors, fonts } from '@/ui/theme';
import { cardShadow, pageText, SpaceGate, VendorPage } from '@/ui/VendorPage';
import { VendorReviewCard } from '@/ui/VendorReviewCard';

const TILES: { kind: EventKind; label: string; icon: IconName }[] = [
  { kind: 'view', label: 'Vues', icon: 'eye' },
  { kind: 'call', label: 'Appels', icon: 'phone' },
  { kind: 'route', label: 'Itinéraires', icon: 'nav' },
  { kind: 'favorite', label: 'Favoris', icon: 'heart' },
];
const signed = (n: number) => `${n > 0 ? '+' : ''}${n} %`;

export default function TableauDeBord() {
  return <SpaceGate>{(space) => <Dashboard space={space} />}</SpaceGate>;
}

/** Vendeur 13 · Tableau de bord */
function Dashboard({ space }: { space: VendorSpace }) {
  const now = useNow();
  const today = isoDay(now);
  const { seenAt, videos } = useSpaceState();
  const { spots } = useMySpots();
  const [period, setPeriod] = useState<Period>(7);
  const other: Period = period === 7 ? 30 : 7;
  const unread = unreadCount(notices(space, videoNotices(videos)), seenAt);
  const bars = dailyViews(space.stats, today);
  const top = Math.max(1, ...bars.map((b) => b.n));
  const added = newThisWeek(space.reviews, now);
  const count = space.reviews.length;

  return (
    <VendorPage
      title={space.spot.name}
      subtitle="Ton spot est en ligne"
      tab="Stats"
      right={
        <Pressable accessibilityRole="button" accessibilityLabel={unread ? `Notifications : ${unread} à lire` : 'Notifications'} onPress={() => router.push('/vendeur/gestion/notifications')} style={styles.bell}>
          <Icon name="bell" />
          {unread > 0 && <View style={styles.dot} />}
        </Pressable>
      }>
      {spots && spots.length > 1 && (
        <Pressable accessibilityRole="button" accessibilityLabel={`Changer de spot : ${spots.length} spots`} onPress={() => router.push('/vendeur/spots')} style={styles.switch}>
          <Icon name="map" size={18} color={colors.orangeFonce} />
          <Text style={styles.switchText}>Changer de spot ({spots.length})</Text>
        </Pressable>
      )}
      <View style={styles.segment}>
        {PERIODS.map((p) => (
          <Pressable key={p} accessibilityRole="button" accessibilityLabel={`${p} jours`} accessibilityState={{ selected: p === period }} aria-selected={p === period} onPress={() => setPeriod(p)} style={[styles.segmentItem, p === period && styles.segmentOn]}>
            <Text style={[styles.segmentText, p === period && { color: colors.creme }]}>{p} jours</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.tiles}>
        {TILES.map((tile) => {
          const main = periodTotal(space.stats, tile.kind, period, today);
          const side = periodTotal(space.stats, tile.kind, other, today);
          return (
            <View key={tile.kind} accessible accessibilityLabel={`${tile.label} : ${main.current} sur ${period} jours`} style={styles.tile}>
              <View style={styles.tileHead}>
                <Icon name={tile.icon} size={15} color={colors.taupe} />
                <Text style={styles.tileLabel}>{tile.label}</Text>
              </View>
              <Text style={styles.value}>{formatPrice(main.current)}</Text>
              <Text style={[styles.change, main.change !== null && main.change < 0 && { color: colors.rougeFonce }, !main.change && { color: colors.taupe }]}>
                {main.change === null ? `sur ${period} j` : `${signed(main.change)} sur ${period} j`}
              </Text>
              <Text style={styles.side}>{other} j : {formatPrice(side.current)}</Text>
            </View>
          );
        })}
      </View>
      {space.stats.length === 0 && <Text style={pageText.help}>Les chiffres arrivent dès que des clients ouvrent ta fiche.</Text>}

      <View style={styles.card}>
        <View style={styles.rating}>
          <Text style={styles.score}>{count ? formatRating(average(space.reviews)) : '–'}</Text>
          <View style={{ gap: 3 }}>
            <Stars value={average(space.reviews)} size={14} />
            <Text style={styles.side2}>{count} avis{added > 0 ? ` · +${added} cette semaine` : ''}</Text>
          </View>
        </View>
        <View accessible accessibilityLabel={`Vues par jour sur 7 jours : ${bars.map((b) => b.n).join(', ')}`} style={styles.chart}>
          {bars.map((b, i) => (
            <View key={b.day} style={styles.column}>
              <View style={styles.barArea}>
                <View style={[styles.bar, { height: `${Math.max(4, Math.round((b.n / top) * 100))}%` }, i === 6 && { backgroundColor: colors.orange }]} />
              </View>
              <Text style={styles.letter}>{b.letter}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.side2}>Vues par jour, 7 derniers jours</Text>
      </View>

      <View style={styles.recentHead}>
        <Text style={styles.heading}>Avis récents</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Tout voir les avis" onPress={() => router.replace('/vendeur/gestion/avis')} style={styles.link}>
          <Text style={styles.linkText}>Tout voir</Text>
        </Pressable>
      </View>
      {space.reviews.slice(0, 2).map((r) => (
        <VendorReviewCard key={r.id} review={r} now={now} />
      ))}
      {count === 0 && <Text style={pageText.help}>Pas encore d’avis.</Text>}

      <Pressable accessibilityRole="button" accessibilityLabel="Revenir à la carte des clients" onPress={() => goTo('/accueil')} style={styles.link}>
        <Text style={[styles.linkText, { textAlign: 'center' }]}>Revenir à la carte des clients</Text>
      </Pressable>
    </VendorPage>
  );
}

const styles = StyleSheet.create({
  bell: { width: 48, height: 48, borderRadius: 99, backgroundColor: colors.blanc, alignItems: 'center', justifyContent: 'center', boxShadow: cardShadow },
  dot: { position: 'absolute', top: 8, right: 9, width: 10, height: 10, borderRadius: 99, backgroundColor: colors.orange },
  switch: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 14, borderRadius: 99, backgroundColor: colors.peche, alignSelf: 'flex-start' },
  switchText: { fontFamily: fonts.textBold, fontSize: 14, color: colors.orangeFonce },
  segment: { flexDirection: 'row', backgroundColor: '#F1E9DA', borderRadius: 99, padding: 3 },
  segmentItem: { flex: 1, minHeight: 44, borderRadius: 99, alignItems: 'center', justifyContent: 'center' },
  segmentOn: { backgroundColor: colors.brun },
  segmentText: { fontFamily: fonts.textBold, fontSize: 15, color: colors.brun },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { flexGrow: 1, flexBasis: '45%', backgroundColor: colors.blanc, borderRadius: 22, padding: 14, boxShadow: cardShadow },
  tileHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tileLabel: { fontFamily: fonts.textSemi, fontSize: 13, color: colors.taupe },
  value: { fontFamily: fonts.display, fontSize: 28, color: colors.brun },
  change: { fontFamily: fonts.textBold, fontSize: 12, color: '#1F6E3F' },
  side: { fontFamily: fonts.textSemi, fontSize: 12, color: colors.taupe, borderTopWidth: 1, borderTopColor: '#F4EDE0', marginTop: 8, paddingTop: 6 },
  side2: { fontFamily: fonts.textSemi, fontSize: 13, color: colors.taupe },
  card: { backgroundColor: colors.blanc, borderRadius: 24, padding: 16, gap: 10, boxShadow: cardShadow },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  score: { fontFamily: fonts.display, fontSize: 36, color: colors.brun },
  chart: { flexDirection: 'row', gap: 8 },
  column: { flex: 1, alignItems: 'center', gap: 4 },
  barArea: { height: 72, alignSelf: 'stretch', justifyContent: 'flex-end' },
  bar: { borderRadius: 8, backgroundColor: colors.orangeClair },
  letter: { fontFamily: fonts.textBold, fontSize: 12, color: colors.taupe },
  recentHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  heading: { fontFamily: fonts.display, fontSize: 20, color: colors.brun },
  link: { minHeight: 44, minWidth: 64, justifyContent: 'center' },
  linkText: { fontFamily: fonts.textBold, fontSize: 14, color: colors.orangeFonce },
});
