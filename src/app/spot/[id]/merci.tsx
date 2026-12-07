import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { myName } from '@/data/me';
import { server } from '@/data/server';
import { useMe } from '@/state/me';
import { Btn } from '@/ui/Btn';
import { Confetti } from '@/ui/Confetti';
import { Mascot } from '@/ui/Mascot';
import { haptic } from '@/ui/motion';
import { Screen, text } from '@/ui/Onboarding';
import { colors, fonts } from '@/ui/theme';

/** 14 · Avis publié */
export default function Merci() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const name = myName(useMe().me);
  useEffect(() => {
    haptic.success(); // petite vibration de réussite à la publication
  }, []);
  const toSpot = () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/spot/[id]', params: { id } }));
  return (
    <Screen>
      <Confetti />
      <View style={styles.center}>
        <View style={styles.circle}>
          <Mascot mood="content" size={210} live />
        </View>
        <Text accessibilityRole="header" style={[text.title, styles.centered]}>{name ? `Merci ${name.split(' ')[0]}, c'est publié\u00a0!` : "Merci, c'est publié\u00a0!"}</Text>
        <Text style={[text.body, styles.centered]}>Ton avis aide les autres à trouver le bon plat.</Text>
        {!server().online && <Text style={styles.test}>Mode test : pour l’instant, il reste sur ce téléphone.</Text>}
      </View>
      <View style={{ gap: 6 }}>
        <Btn label="Retour au spot" block onPress={toSpot} />
        <Btn label="Voir mes avis" kind="ghost" block onPress={() => router.replace('/mes-avis')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  circle: { width: 260, height: 260, maxWidth: '100%', borderRadius: 999, backgroundColor: colors.peche, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  centered: { textAlign: 'center', marginBottom: 0 },
  test: { fontFamily: fonts.textBold, fontSize: 13, color: colors.taupe, textAlign: 'center', marginBottom: 16 },
});
