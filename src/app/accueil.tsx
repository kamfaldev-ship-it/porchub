import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { activeCount, clusterSpots, Criteria, distanceMeters, filterSpots, LatLng, MapItem, NO_CRITERIA, openStatus, Region, regionAround, toggleIn, zoom } from '@/data/logic';
import { COMMUNE_CENTERS, Spot } from '@/data/spots';
import { Legend } from '@/map/Legend';
import { SpotMap } from '@/map/SpotMap';
import { SpotSheet } from '@/map/SpotSheet';
import { goTo, openTab } from '@/nav';
import { useMe } from '@/state/me';
import { usePreferences } from '@/state/preferences';
import { useSearch } from '@/state/search';
import { useSpots } from '@/state/spots';
import { useNow } from '@/state/useNow';
import { Chip } from '@/ui/Chip';
import { FilterButton } from '@/ui/FilterButton';
import { SpotItem } from '@/ui/SpotItem';
import { Icon, IconName } from '@/ui/Icon';
import { Loading } from '@/ui/Loading';
import { Tabbar, useTabbarSpace } from '@/ui/Tabbar';
import { Toast, useToast } from '@/ui/Toast';
import { colors, fonts } from '@/ui/theme';

export default function Accueil() {
  const { commune, ready } = usePreferences();
  const meReady = useMe().ready;
  // On attend la commune enregistrée avant de placer la carte.
  return ready && meReady ? <CarteAccueil key={commune} center={COMMUNE_CENTERS[commune]} /> : <Loading />;
}

/** Filtres rapides de la carte : ils modifient les mêmes critères que l'écran 10. */
const QUICK: { label: string; on: (c: Criteria) => boolean; toggle: (c: Criteria) => Criteria }[] = [
  { label: 'Ouvert maintenant', on: (c) => c.openNow, toggle: (c) => ({ ...c, openNow: !c.openNow }) },
  { label: 'Grill', on: (c) => c.types.includes('grill'), toggle: (c) => ({ ...c, types: toggleIn(c.types, 'grill') }) },
  { label: 'Lounge', on: (c) => c.types.includes('lounge'), toggle: (c) => ({ ...c, types: toggleIn(c.types, 'lounge') }) },
  { label: 'Livraison', on: (c) => c.delivery, toggle: (c) => ({ ...c, delivery: !c.delivery }) },
];

/** 05 · Carte d'Abidjan */
function CarteAccueil({ center }: { center: LatLng }) {
  const insets = useSafeAreaInsets();
  const space = useTabbarSpace();
  const now = useNow();
  const { spots: allSpots } = useSpots();
  const toast = useToast();
  const [camera, setCamera] = useState<Region>(() => regionAround(center));
  const [region, setRegion] = useState<Region>(camera);
  const { criteria, setCriteria, position, setPosition } = useSearch();
  const [legend, setLegend] = useState(false);
  const [selected, setSelected] = useState<Spot | null>(null);
  const locating = useRef(false);

  const origin = position ?? center;
  const spots = useMemo(() => filterSpots(allSpots, criteria, now, origin), [allSpots, criteria, now, origin]);
  const items = useMemo(() => clusterSpots(spots, region.latitudeDelta), [spots, region.latitudeDelta]);
  const nearest = useMemo(() => [...spots].sort((a, b) => distanceMeters(origin, a) - distanceMeters(origin, b))[0], [spots, origin]);

  // Mémorisé : la carte web le surveille.
  const onRegionChange = useCallback((r: Region) => setRegion(r), []);
  const move = (next: Region) => {
    setCamera(next);
    setRegion(next);
  };


  const aroundMe = async () => {
    if (locating.current) return;
    locating.current = true;
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return router.push('/localisation-refusee');
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const here = { latitude: coords.latitude, longitude: coords.longitude };
      setPosition(here);
      move(regionAround(here, 0.04));
    } catch {
      toast.show('Position introuvable pour le moment.');
    } finally {
      locating.current = false;
    }
  };

  const openCluster = (item: MapItem) => move(zoom({ ...region, latitude: item.latitude, longitude: item.longitude }, 0.45));

  return (
    <View style={styles.root}>
      <SpotMap camera={camera} items={items} isOpen={(s) => openStatus(s, now).open} onRegionChange={onRegionChange} onSpotPress={setSelected} onClusterPress={openCluster} />

      <View style={[styles.top, { paddingTop: insets.top + 12 }]} pointerEvents="box-none">
        <View style={styles.searchRow}>
          <Pressable accessibilityRole="button" accessibilityLabel="Rechercher" onPress={() => router.push('/recherche')} style={styles.search}>
            <Icon name="search" />
            <Text numberOfLines={1} style={styles.searchText}>Un spot, un plat, une commune</Text>
          </Pressable>
          <FilterButton active={activeCount(criteria) > 0} onPress={() => router.push('/filtres')} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.chips}>
          {QUICK.map((f) => (
            <Chip key={f.label} label={f.label} on={f.on(criteria)} onPress={() => setCriteria(f.toggle(criteria))} />
          ))}
        </ScrollView>
        <Pill icon="help" label="Légende" onPress={() => setLegend(true)} light />
      </View>

      <View style={styles.bottom} pointerEvents="box-none">
        <View style={styles.controlsRow} pointerEvents="box-none">
          <Pill icon="list" label="Liste" onPress={() => goTo('/liste')} />
          <View style={styles.controls} pointerEvents="box-none">
            <View style={styles.zoom}>
              <Round icon="plus" label="Zoom avant" onPress={() => move(zoom(region, 0.5))} />
              <View style={styles.separator} />
              <Round icon="minus" label="Zoom arrière" onPress={() => move(zoom(region, 2))} />
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Autour de moi" onPress={aroundMe} style={styles.locate}>
              <Icon name="nav" size={24} />
            </Pressable>
          </View>
        </View>
        <View style={styles.cardArea}>
          <Toast message={toast.message} />
          {nearest ? (
            <SpotItem spot={nearest} open={openStatus(nearest, now).open} distance={distanceMeters(origin, nearest)} onPress={() => setSelected(nearest)} />
          ) : (
            <View style={styles.empty}>
              <Text style={styles.emptyText}>Aucun spot avec ces filtres.</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Effacer les filtres" onPress={() => setCriteria(NO_CRITERIA)} style={styles.reset}>
                <Text style={styles.resetText}>Effacer les filtres</Text>
              </Pressable>
            </View>
          )}
        </View>
        <View style={{ height: space }} />
        <Tabbar active="Carte" onPress={(tab) => openTab(tab, 'Carte')} />
      </View>

      <Legend visible={legend} onClose={() => setLegend(false)} />
      <SpotSheet spot={selected} origin={origin} now={now} onClose={() => setSelected(null)} onFull={({ id }) => {
        setSelected(null);
        router.push({ pathname: '/spot/[id]', params: { id } });
      }} />
    </View>
  );
}

const Pill = ({ icon, label, onPress, light }: { icon: IconName; label: string; onPress: () => void; light?: boolean }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.pill, light ? styles.pillLight : styles.pillDark]}>
    <Icon name={icon} size={18} color={light ? colors.brun : colors.creme} />
    <Text style={{ fontFamily: light ? fonts.textBold : fonts.display, fontSize: light ? 14 : 16, color: light ? colors.brun : colors.creme }}>{label}</Text>
  </Pressable>
);

const Round = ({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.round}>
    <Icon name={icon} />
  </Pressable>
);

const shadow = '0px 6px 18px rgba(58,26,20,0.2)';
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F3EAD8', overflow: 'hidden' },
  top: { position: 'absolute', left: 0, right: 0, top: 0, gap: 10 },
  searchRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 16 },
  search: { flex: 1, height: 52, flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 16, paddingRight: 8, borderRadius: 999, backgroundColor: colors.blanc, boxShadow: shadow },
  searchText: { flex: 1, fontFamily: fonts.textSemi, fontSize: 14.5, color: colors.taupe },
  chips: { gap: 8, paddingHorizontal: 16, paddingVertical: 2 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', borderRadius: 999, boxShadow: shadow },
  pillLight: { height: 44, paddingHorizontal: 16, backgroundColor: colors.blanc, marginLeft: 16 },
  pillDark: { height: 48, paddingHorizontal: 20, backgroundColor: colors.brun },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  controlsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', paddingHorizontal: 16 },
  controls: { gap: 10, alignItems: 'center' },
  zoom: { backgroundColor: colors.blanc, borderRadius: 24, boxShadow: shadow },
  round: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  separator: { height: 1, backgroundColor: '#EFE5D3' },
  locate: { width: 56, height: 56, borderRadius: 99, backgroundColor: colors.orange, alignItems: 'center', justifyContent: 'center', boxShadow: '0px 8px 20px rgba(249,106,27,0.45)' },
  cardArea: { paddingHorizontal: 16, paddingVertical: 12, gap: 8 },
  empty: { backgroundColor: colors.blanc, borderRadius: 24, padding: 14, alignItems: 'center' },
  emptyText: { fontFamily: fonts.textBold, fontSize: 15, color: colors.brun },
  reset: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  resetText: { fontFamily: fonts.textBold, fontSize: 15, color: colors.orangeFonce },
});
