import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';
import { usePreferences } from '@/state/preferences';
import { Btn } from '@/ui/Btn';
import { Mascot } from '@/ui/Mascot';
import { Screen } from '@/ui/Onboarding';
import { colors, fonts } from '@/ui/theme';

/** 01 · Splash */
export default function Splash() {
  const { onboarded, ready } = usePreferences();
  return (
    <Screen background={colors.brun}>
      <StatusBar style="light" />
      <View style={styles.center}>
        <View style={styles.halo}>
          <Mascot mood="content" size={200} />
        </View>
        <Text accessibilityRole="header" style={styles.logo}>
          Porc<Text style={{ color: colors.orangeClair }}>Hub</Text>
        </Text>
        <Text style={styles.slogan}>{"Le porc à Abidjan, c'est ici !"}</Text>
      </View>
      <Btn label="Commencer" disabled={!ready} onPress={() => (onboarded ? router.replace('/accueil') : router.push('/onboarding/valeur'))} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18, paddingVertical: 24 },
  halo: { width: 250, height: 250, borderRadius: 99, backgroundColor: colors.orange, alignItems: 'center', justifyContent: 'center' },
  logo: { fontFamily: fonts.display, fontSize: 56, color: colors.creme },
  slogan: { fontFamily: fonts.displayMedium, fontSize: 20, color: colors.creme, textAlign: 'center' },
});
