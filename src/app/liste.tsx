import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { activeCount, distanceMeters, filterSpots, NO_CRITERIA, openStatus, Sort, SORTS, sortSpots } from '@/data/logic';
import { Spot } from '@/data/spots';
import { SpotSheet } from '@/map/SpotSheet';
import { goTo, openTab } from '@/nav';
import { useMe } from '@/state/me';
import { usePreferences } from '@/state/preferences';
import { useOrigin, useSearch } from '@/state/search';
import { useSpots } from '@/state/spots';
import { useNow } from '@/state/useNow';
import { Btn } from '@/ui/Btn';
import { Chip } from '@/ui/Chip';
import { FilterButton } from '@/ui/FilterButton';
import { Icon } from '@/ui/Icon';
import { Loading } from '@/ui/Loading';
import { usePull } from '@/ui/usePull';
import { Mascot } from '@/ui/Mascot';
import { SpotItem } from '@/ui/SpotItem';
import { Tabbar, useTabbarSpace } from '@/ui/Tabbar';
import { colors, fonts } from '@/ui/theme';

export default function Liste() {
  const { ready } = usePreferences();
  const meReady = useMe().ready;
  return ready && meReady ? <VueListe /> : <Loading />;
}

/** 09 · Vue liste */
function VueListe() {
  const { commune } = usePreferences();
  const { criteria, setCriteria, position } = useSearch();
  const origin = useOrigin();
  const { spots: allSpots, refresh } = useSpots();
  const pull = usePull(refresh);
  const space = useTabbarSpace();
  const now = useNow();
  const [sort, setSort] = useState<Sort>('Distance');
  const [selected, setSelected] = useState<Spot | null>(null);
  const spots = useMemo(() => sortSpots(filterSpots(allSpots, criteria, now, origin), sort, now, origin), [allSpots, criteria, now, origin, sort]);

  const place = criteria.communes.length === 1 ? criteria.communes[0] : criteria.communes.length ? `${criteria.communes.length} communes` : position ? 'Près de ta position' : commune;

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.root}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={styles.title}>Autour de toi</Text>
            <Text style={styles.subtitle}>{spots.length} {spots.length > 1 ? 'spots' : 'spot'} · {place}</Text>
          </View>
          <FilterButton size={48} active={activeCount(criteria) > 0} onPress={() => router.push('/filtres')} />
        </View>
        <View style={styles.segment}>
          <Pressable accessibilityRole="button" accessibilityLabel="Carte" onPress={() => goTo('/accueil')} style={styles.segmentItem}>
            <Icon name="map" size={18} color={colors.brunDoux} />
            <Text style={styles.segmentText}>Carte</Text>
          </Pressable>
          <View style={[styles.segmentItem, styles.segmentOn]}>
            <Icon name="list" size={18} color={colors.creme} />
            <Text style={[styles.segmentText, { color: colors.creme }]}>Liste</Text>
          </View>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sorts}>
          <Text style={styles.sortLabel}>Trier</Text>
          {SORTS.map((s) => (
            <Chip key={s} label={s} on={s === sort} onPress={() => setSort(s)} />
          ))}
        </ScrollView>
      </View>

      <FlatList
        key={sort}
        data={spots}
        keyExtractor={(s) => s.id}
        style={{ flex: 1 }}
        refreshing={pull.refreshing}
        onRefresh={pull.onRefresh}
        contentContainerStyle={[styles.list, { paddingBottom: space }]}
        renderItem={({ item, index }) => <SpotItem video index={index} spot={item} open={openStatus(item, now).open} distance={distanceMeters(origin, item)} onPress={() => setSelected(item)} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Mascot mood="triste" size={130} live />
            <Text style={styles.emptyTitle}>Aucun spot avec ces filtres.</Text>
            <Btn label="Effacer les filtres" onPress={() => setCriteria(NO_CRITERIA)} />
          </View>
        }
      />
      <Tabbar active="Liste" onPress={(tab) => openTab(tab, 'Liste')} />
      <SpotSheet spot={selected} origin={origin} now={now} onClose={() => setSelected(null)} onFull={({ id }) => {
        setSelected(null);
        router.push({ pathname: '/spot/[id]', params: { id } });
      }} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.creme },
  header: { paddingTop: 12, paddingBottom: 6 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
  title: { fontFamily: fonts.display, fontSize: 28, color: colors.brun },
  subtitle: { fontFamily: fonts.textSemi, fontSize: 14, color: colors.taupe, marginTop: 2 },
  segment: { flexDirection: 'row', backgroundColor: '#F4EDE0', borderRadius: 99, padding: 4, marginHorizontal: 16, marginTop: 14, marginBottom: 12 },
  segmentItem: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 44, borderRadius: 99 },
  segmentOn: { backgroundColor: colors.brun },
  segmentText: { fontFamily: fonts.display, fontSize: 16, color: colors.brunDoux },
  sorts: { alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  sortLabel: { fontFamily: fonts.textBold, fontSize: 14, color: colors.taupe },
  list: { padding: 16, paddingTop: 8, gap: 12, flexGrow: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  emptyTitle: { fontFamily: fonts.display, fontSize: 20, color: colors.brun, textAlign: 'center' },
});
