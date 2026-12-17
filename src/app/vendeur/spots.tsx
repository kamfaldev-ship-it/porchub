import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { server } from '@/data/server';
import { EMPTY_DRAFT, MAX_SPOTS, SpotSummary, spotStatus } from '@/data/vendor';
import { back } from '@/nav';
import { useMe } from '@/state/me';
import { useMySpots } from '@/state/useMySpots';
import { useVendor } from '@/state/vendor';
import { Btn } from '@/ui/Btn';
import { Icon } from '@/ui/Icon';
import { Mascot } from '@/ui/Mascot';
import { BackButton } from '@/ui/Onboarding';
import { colors, fonts } from '@/ui/theme';

export default function MesSpots() {
  const { me, ready } = useMe();
  if (!ready) return <View style={styles.root} />;
  if (!me.session) return <Redirect href={{ pathname: '/vendeur/compte', params: { mode: 'connexion' } }} />;
  return <Liste />;
}

/** Tous les spots du compte : on choisit celui qu'on gère, ou on en ajoute un. */
function Liste() {
  const { spots, loading, retry } = useMySpots();
  const { begin } = useVendor();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const open = async (spot: SpotSummary) => {
    if (busy) return;
    setError(null);
    if (!spot.active) {
      setBusy(spot.id);
      const result = await server().switchSpot(spot.id);
      setBusy(null);
      if (!result.ok) return setError(result.message);
    }
    router.replace(spot.published ? '/vendeur/gestion' : '/vendeur/mon-spot');
  };
  const add = () => {
    begin(EMPTY_DRAFT, true);
    router.push('/vendeur/spot');
  };

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        <BackButton onPress={() => back('/profil')} />
        <Text accessibilityRole="header" style={styles.title}>Mes spots</Text>
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        {!server().online ? (
          <Text style={styles.help}>Mode test : aucun serveur n’est relié.</Text>
        ) : spots === undefined ? (
          <View style={styles.state}>
            <Mascot mood={loading ? 'content' : 'triste'} size={96} />
            <Text style={styles.help}>{loading ? 'Un instant…' : 'Impossible de charger tes spots. Vérifie ta connexion.'}</Text>
            {!loading && <Btn label="Réessayer" onPress={retry} />}
          </View>
        ) : (
          <>
            <Text style={styles.help}>Chaque spot a sa fiche, ses photos, ses vidéos, ses horaires et ses avis. Choisis celui que tu veux gérer.</Text>
            {spots.map((spot) => (
              <Pressable
                key={spot.id}
                accessibilityRole="button"
                accessibilityLabel={`${spot.name}, ${spot.commune}, ${spotStatus(spot)}${spot.active ? ', affiché' : ''}`}
                accessibilityState={{ selected: spot.active, busy: busy === spot.id }}
                onPress={() => { void open(spot); }}
                style={[styles.card, spot.active && styles.active]}>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={2} style={styles.name}>{spot.name}</Text>
                  <Text style={styles.line}>{[spot.commune, spotStatus(spot)].filter(Boolean).join(' · ')}</Text>
                  {!spot.published && !!spot.refusal && <Text style={styles.refusal}>{spot.refusal}</Text>}
                </View>
                {spot.active ? <Text style={styles.badge}>Affiché</Text> : <Icon name={busy === spot.id ? 'clock' : 'chev-r'} size={18} color={colors.taupe} />}
              </Pressable>
            ))}
            {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
            {spots.length < MAX_SPOTS ? (
              <Btn label="Ajouter un spot" icon="plus" block onPress={add} />
            ) : (
              <Text style={styles.help}>Tu as atteint la limite de {MAX_SPOTS} spots.</Text>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.creme },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, width: '100%', maxWidth: 430, alignSelf: 'center' },
  title: { flex: 1, fontFamily: fonts.display, fontSize: 24, color: colors.brun },
  body: { paddingHorizontal: 20, paddingBottom: 24, gap: 12, width: '100%', maxWidth: 430, alignSelf: 'center' },
  state: { alignItems: 'center', gap: 10, paddingVertical: 8 },
  help: { fontFamily: fonts.textSemi, fontSize: 15, lineHeight: 22, color: colors.brunDoux },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, backgroundColor: colors.blanc, borderRadius: 22, padding: 16, borderWidth: 2, borderColor: 'transparent', boxShadow: '0px 4px 14px rgba(58,26,20,0.08)' },
  active: { borderColor: colors.orange },
  name: { fontFamily: fonts.display, fontSize: 19, color: colors.brun },
  line: { fontFamily: fonts.textSemi, fontSize: 14, color: colors.taupe },
  refusal: { fontFamily: fonts.textSemi, fontSize: 13, lineHeight: 19, color: colors.rougeFonce, marginTop: 4 },
  badge: { fontFamily: fonts.textBold, fontSize: 12, color: colors.brun, backgroundColor: colors.peche, borderRadius: 99, paddingVertical: 4, paddingHorizontal: 10, overflow: 'hidden' },
  error: { fontFamily: fonts.textSemi, fontSize: 14, color: colors.rougeFonce },
});
