import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Criteria, distanceMeters, formatPrice, NO_CRITERIA, openStatus, search, sortSpots } from '@/data/logic';
import { Spot } from '@/data/spots';
import { SpotSheet } from '@/map/SpotSheet';
import { back, goTo } from '@/nav';
import { COMMUNES } from '@/state/preferences';
import { useOrigin, useSearch } from '@/state/search';
import { useSpots } from '@/state/spots';
import { useNow } from '@/state/useNow';
import { Btn } from '@/ui/Btn';
import { Chip } from '@/ui/Chip';
import { Icon } from '@/ui/Icon';
import { Mascot } from '@/ui/Mascot';
import { SearchField } from '@/ui/SearchField';
import { SpotItem } from '@/ui/SpotItem';
import { colors, fonts } from '@/ui/theme';

const SCOPES = ['Tout', 'Spots', 'Plats', 'Communes'] as const;

/** 12 · Résultats de recherche (et 20 · Aucun résultat) */
export default function Resultats() {
  const params = useLocalSearchParams<{ q?: string }>();
  const [query, setQuery] = useState(params.q ?? '');
  const [scope, setScope] = useState<(typeof SCOPES)[number]>('Tout');
  const [selected, setSelected] = useState<Spot | null>(null);
  const { setCriteria, remember } = useSearch();
  const origin = useOrigin();
  const now = useNow();
  const results = search(useSpots().spots, query, COMMUNES);
  const spots = sortSpots(results.spots, 'Distance', now, origin);

  const shows = (s: 'Spots' | 'Plats' | 'Communes') => (scope === 'Tout' || scope === s) && (s === 'Spots' ? spots : s === 'Plats' ? results.dishes : results.communes).length > 0;
  const nothing = !shows('Spots') && !shows('Plats') && !shows('Communes');
  const openList = (patch: Partial<Criteria>) => {
    remember(query);
    setCriteria({ ...NO_CRITERIA, ...patch });
    goTo('/liste');
  };
  const toSearch = () => back();

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        <SearchField value={query} onChange={setQuery} onSubmit={() => remember(query)} onBack={toSearch} onClear={() => (router.canGoBack() ? router.back() : router.replace('/recherche'))} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {SCOPES.map((s) => (
            <Chip key={s} label={s} on={s === scope} onPress={() => setScope(s)} />
          ))}
        </ScrollView>
      </View>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {nothing && (
          <View style={styles.empty}>
            <Mascot mood="triste" size={150} live />
            <Text style={styles.emptyTitle}>{query.trim() ? `Rien trouvé pour « ${query.trim()} »` : 'Écris un spot, un plat ou une commune.'}</Text>
            <Text style={styles.sub}>Essaie un autre mot ou choisis « Tout ».</Text>
            <Btn label="Voir tous les spots" onPress={() => openList({})} />
          </View>
        )}
        {shows('Spots') && (
          <>
            <Text style={styles.section}>Spots</Text>
            {spots.map((s, i) => (
              <SpotItem key={s.id} index={i} spot={s} open={openStatus(s, now).open} distance={distanceMeters(origin, s)} onPress={() => { remember(query); setSelected(s); }} />
            ))}
          </>
        )}
        {shows('Plats') && (
          <>
            <Text style={styles.section}>Plats</Text>
            {results.dishes.map((d) => (
              <Row key={d.name} title={d.name} detail={`${d.count} ${d.count > 1 ? 'spots' : 'spot'} · à partir de ${formatPrice(d.from)} F`} onPress={() => openList({ dishes: [d.name] })} />
            ))}
          </>
        )}
        {shows('Communes') && (
          <>
            <Text style={styles.section}>Communes</Text>
            {results.communes.map((c) => (
              <Row key={c.name} title={c.name} detail={`${c.count} ${c.count > 1 ? 'spots' : 'spot'}`} onPress={() => openList({ communes: [c.name] })} />
            ))}
          </>
        )}
      </ScrollView>
      <SpotSheet spot={selected} origin={origin} now={now} onClose={() => setSelected(null)} onFull={({ id }) => {
        setSelected(null);
        router.push({ pathname: '/spot/[id]', params: { id } });
      }} />
    </SafeAreaView>
  );
}

const Row = ({ title, detail, onPress }: { title: string; detail: string; onPress: () => void }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={`${title}, ${detail}`} onPress={onPress} style={styles.row}>
    <View style={{ flex: 1 }}>
      <Text style={styles.rowTitle}>{title}</Text>
      <Text style={styles.sub}>{detail}</Text>
    </View>
    <Icon name="chev-r" />
  </Pressable>
);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.creme },
  header: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8, gap: 12 },
  body: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24, gap: 12, flexGrow: 1 },
  section: { fontFamily: fonts.display, fontSize: 20, color: colors.brun, marginHorizontal: 4, marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.blanc, borderRadius: 24, paddingVertical: 14, paddingHorizontal: 18, minHeight: 64, boxShadow: '0px 4px 14px rgba(58,26,20,0.1)' },
  rowTitle: { fontFamily: fonts.display, fontSize: 18, color: colors.brun },
  sub: { fontFamily: fonts.textSemi, fontSize: 14, color: colors.taupe, textAlign: 'left' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  emptyTitle: { fontFamily: fonts.display, fontSize: 22, color: colors.brun, textAlign: 'center' },
});
