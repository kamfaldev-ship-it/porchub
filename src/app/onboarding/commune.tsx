import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Commune, COMMUNES, usePreferences } from '@/state/preferences';
import { useSearch } from '@/state/search';
import { Btn } from '@/ui/Btn';
import { Chip } from '@/ui/Chip';
import { Mascot } from '@/ui/Mascot';
import { BackButton, Dots, Screen, text } from '@/ui/Onboarding';

/** 04 · Commune (dernière étape de la présentation) */
export default function ChoixCommune() {
  const { commune, communeChosen, update } = usePreferences();
  const { setPosition } = useSearch();
  // Rien n'est présélectionné : la commune est obligatoire, la personne la choisit elle-même.
  const [pick, setPick] = useState<Commune | null>(communeChosen ? commune : null);
  const done = () => {
    if (!pick) return;
    update({ commune: pick, communeChosen: true, onboarded: true });
    // La commune choisie redevient le point de départ des distances.
    setPosition(null);
    if (router.canDismiss()) router.dismissAll();
    router.replace('/accueil');
  };
  return (
    <Screen>
      {router.canGoBack() ? <BackButton onPress={() => router.back()} /> : <View style={{ minHeight: 44 }} />}
      <View style={styles.head}>
        <Mascot mood="clin" size={84} live />
        <Text accessibilityRole="header" style={[text.title, styles.title]}>Tu es dans quelle commune ?</Text>
      </View>
      <Text style={[text.body, { fontSize: 16, marginBottom: 20 }]}>{"On commence par là, c'est obligatoire. Tu pourras en changer à tout moment."}</Text>
      <View style={styles.chips}>
        {COMMUNES.map((c) => (
          <Chip key={c} label={c} on={c === pick} onPress={() => setPick(c)} />
        ))}
      </View>
      <Dots index={3} />
      {!pick && <Text style={[text.body, { fontSize: 14, textAlign: 'center', marginBottom: 8 }]}>Choisis ta commune pour continuer.</Text>}
      <Btn label="C'est parti" block disabled={!pick} onPress={done} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 16, marginBottom: 20 },
  title: { flex: 1, fontSize: 32, lineHeight: 36, marginBottom: 0 },
  chips: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignContent: 'flex-start', marginBottom: 24 },
});
