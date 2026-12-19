import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { distanceMeters, LatLng, regionAround } from '@/data/logic';
import { server } from '@/data/server';
import { COMMUNE_CENTERS } from '@/data/spots';
import { firstInvalidStep, inAbidjan, SpotDraft, Step, stepError } from '@/data/vendor';
import { MIN_QUERY, Place, searchPlaces } from '@/lib/places';
import { PickMap } from '@/map/PickMap';
import { goTo } from '@/nav';
import { useStep } from '@/state/useStep';
import { useVendor } from '@/state/vendor';
import { Btn } from '@/ui/Btn';
import { Icon } from '@/ui/Icon';
import { SpotMarker } from '@/ui/Marker';
import { TextField } from '@/ui/TextField';
import { colors, fonts } from '@/ui/theme';
import { VendorGate, VendorStep } from '@/ui/VendorStep';

export default function PositionVendeur() {
  return <VendorGate>{(draft) => <Position draft={draft} />}</VendorGate>;
}

const ZOOM = 0.008;
/** En dessous de ce déplacement, la carte n'a pas été touchée. */
const MOVED_METERS = 30;
const STEP_NAMES: Record<Step, string> = { spot: 'Ton spot', menu: 'Ton menu', horaires: 'Tes horaires', service: 'Ton service', prix: 'Tes prix', position: 'Sur la carte' };

/** Vendeur 08 · Position sur la carte */
function Position({ draft }: { draft: SpotDraft }) {
  const { error, setError, set, back } = useStep(draft, 'position', '/vendeur/prix');
  const { clear, adding } = useVendor();
  const [start] = useState<LatLng>(() => draft.position ?? COMMUNE_CENTERS[draft.commune] ?? COMMUNE_CENTERS.Cocody);
  const [camera, setCamera] = useState(() => regionAround(start, ZOOM));
  const [locating, setLocating] = useState(false);
  const [sending, setSending] = useState(false);
  const busy = useRef(false); // bloque le double toucher avant le nouveau rendu
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  const move = (center: LatLng) =>
    set((d) => (!d.position && distanceMeters(center, start) < MOVED_METERS ? d : { ...d, position: center }));

  const locate = async () => {
    setLocating(true);
    setError(null);
    try {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (!granted) return setError('Autorise la position dans les réglages, ou déplace la carte.');
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const here = { latitude: coords.latitude, longitude: coords.longitude };
      if (!inAbidjan(here)) return setError('Ta position est en dehors du grand Abidjan. Déplace la carte à la main.');
      set({ position: here });
      setCamera(regionAround(here, ZOOM));
    } catch {
      setError('Position introuvable. Déplace la carte à la main.');
    } finally {
      setLocating(false);
    }
  };

  /* Recherche d'un repère : on tape « mairie », on choisit, la carte s'y place, puis on affine au doigt. */
  const [query, setQuery] = useState('');
  // Le résultat garde la saisie qu'il répond : une réponse en retard ne s'affiche jamais pour un autre texte.
  const [result, setResult] = useState<{ query: string; places: Place[] | null } | null>(null);
  const typed = query.trim().length >= MIN_QUERY;
  const searching = typed && result?.query !== query;
  const found = typed && result?.query === query ? result.places : undefined;
  useEffect(() => {
    if (query.trim().length < MIN_QUERY) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const places = await searchPlaces(query, { latitude: camera.latitude, longitude: camera.longitude }, controller.signal);
      if (!controller.signal.aborted) setResult({ query, places });
    }, 450);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // La carte qui bouge ne doit pas relancer la recherche : seule la saisie compte.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);
  const pick = (place: Place) => {
    set({ position: place.position });
    setCamera(regionAround(place.position, ZOOM));
    setQuery('');
    setError(null);
  };

  const send = async () => {
    if (busy.current) return;
    const own = stepError(draft, 'position');
    if (own) return setError(own);
    const missing = firstInvalidStep(draft);
    if (missing) return setError(`À corriger à l’étape « ${STEP_NAMES[missing]} » : ${stepError(draft, missing)}`);
    busy.current = true;
    setSending(true);
    setError(null);
    const result = await (adding ? server().submitSpot(draft, true) : server().submitSpot(draft));
    busy.current = false;
    if (result.ok) clear();
    if (!alive.current) return;
    setSending(false);
    if (!result.ok) return setError(result.message);
    // La saisie est terminée : « retour » ne doit pas y ramener.
    goTo('/profil');
    router.push({ pathname: '/vendeur/mon-spot', params: { envoye: '1' } });
  };

  return (
    <VendorStep title="Sur la carte" step={8} fixed onBack={back} error={error} action={{ label: sending ? 'Envoi…' : 'Envoyer mon spot', disabled: sending, onPress: () => { void send(); } }}>
      <View style={styles.map}>
        <PickMap camera={camera} onMove={move} />
        <View pointerEvents="none" style={styles.center}>
          <View style={styles.pin}><SpotMarker type={draft.type ?? 'four'} size={64} /></View>
          <View style={styles.dot} />
        </View>
        <View style={styles.search}>
          <TextField
            accessibilityLabel="Chercher un repère"
            placeholder="Chercher un repère : mairie, marché…"
            returnKeyType="search"
            autoCorrect={false}
            value={query}
            onChangeText={setQuery}
            style={styles.searchField}
          />
          {typed && (
            <View style={styles.results}>
              {searching && <ActivityIndicator accessibilityLabel="Recherche" color={colors.orangeFonce} style={{ padding: 14 }} />}
              {!searching && found?.map((p) => (
                <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${p.name}${p.detail ? `, ${p.detail}` : ''}`} onPress={() => pick(p)} style={styles.result}>
                  <Icon name="pin" size={18} color={colors.orangeFonce} />
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={styles.resultName}>{p.name}</Text>
                    {!!p.detail && <Text numberOfLines={1} style={styles.resultDetail}>{p.detail}</Text>}
                  </View>
                </Pressable>
              ))}
              {!searching && result?.query === query && (!found || !found.length) && (
                <Text style={styles.none}>{found === null ? 'Recherche impossible pour le moment. Déplace la carte à la main.' : 'Aucun repère trouvé. Essaie un autre mot, ou déplace la carte.'}</Text>
              )}
            </View>
          )}
        </View>
        {!query && (
          <View pointerEvents="none" style={styles.tip}>
            <Icon name="pin" size={20} color={colors.orangeFonce} />
            <Text style={styles.tipText}>Déplace la carte pour placer ton spot</Text>
          </View>
        )}
      </View>
      <View style={styles.below}>
        <Text numberOfLines={2} style={styles.address}>{[draft.address.trim(), draft.commune].filter(Boolean).join(' · ')}</Text>
        <Btn label={locating ? 'Recherche…' : 'Utiliser ma position'} icon="nav" kind="outline" size="sm" block disabled={locating || sending} onPress={() => { void locate(); }} />
      </View>
    </VendorStep>
  );
}

const styles = StyleSheet.create({
  map: { flex: 1, minHeight: 160, overflow: 'hidden', marginTop: 6 },
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  // La pointe du repère tombe sur le centre exact de la carte.
  pin: { position: 'absolute', transform: [{ translateY: -32 }] },
  dot: { width: 10, height: 10, borderRadius: 99, backgroundColor: colors.brun, borderWidth: 2, borderColor: colors.blanc },
  search: { position: 'absolute', left: 16, right: 16, top: 12, zIndex: 5 },
  searchField: { boxShadow: '0px 4px 14px rgba(58,26,20,0.18)' },
  results: { marginTop: 6, backgroundColor: colors.blanc, borderRadius: 18, overflow: 'hidden', boxShadow: '0px 6px 18px rgba(58,26,20,0.22)' },
  result: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: '#F1E7D6' },
  resultName: { fontFamily: fonts.textBold, fontSize: 15, color: colors.brun },
  resultDetail: { fontFamily: fonts.text, fontSize: 13, color: colors.taupe },
  none: { fontFamily: fonts.text, fontSize: 14, lineHeight: 20, color: colors.taupe, padding: 14 },
  tip: { position: 'absolute', left: 16, right: 16, top: 72, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.blanc, borderRadius: 20, paddingVertical: 12, paddingHorizontal: 16, boxShadow: '0px 4px 14px rgba(58,26,20,0.08)' },
  tipText: { flex: 1, fontFamily: fonts.textBold, fontSize: 14, color: colors.brun },
  below: { paddingHorizontal: 20, paddingVertical: 10, gap: 8 },
  address: { fontFamily: fonts.textSemi, fontSize: 15, color: colors.brunDoux },
});
