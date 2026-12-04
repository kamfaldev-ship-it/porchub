import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { COMMUNES, usePreferences } from '@/state/preferences';
import { useSearch } from '@/state/search';
import { Btn } from '@/ui/Btn';
import { Chip } from '@/ui/Chip';
import { Mascot } from '@/ui/Mascot';
import { BackButton, Dots, Screen, text } from '@/ui/Onboarding';

/** 04 · Commune */
export default function ChoixCommune() {
  const { commune, update } = usePreferences();
  const { setPosition } = useSearch();
  const done = () => {
    update({ onboarded: true });
    // La commune choisie redevient le point de départ des distances.
    setPosition(null);
    if (router.canDismiss()) router.dismissAll();
    router.replace('/accueil');
  };
  return (
    <Screen>
      <BackButton onPress={() => router.back()} />
      <View style={styles.head}>
        <Mascot mood="clin" size={84} live />
        <Text accessibilityRole="header" style={[text.title, styles.title]}>Tu es dans quelle commune ?</Text>
      </View>
      <Text style={[text.body, { fontSize: 16, marginBottom: 20 }]}>On commence par là. Tu pourras en changer à tout moment.</Text>
      <View style={styles.chips}>
        {COMMUNES.map((c) => (
          <Chip key={c} label={c} on={c === commune} onPress={() => update({ commune: c })} />
        ))}
      </View>
      <Dots index={2} />
      <Btn label="C'est parti" block onPress={done} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 16, marginBottom: 20 },
  title: { flex: 1, fontSize: 32, lineHeight: 36, marginBottom: 0 },
  chips: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignContent: 'flex-start', marginBottom: 24 },
});
