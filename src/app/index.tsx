import { router } from 'expo-router';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';
import { useMe } from '@/state/me';
import { usePreferences } from '@/state/preferences';
import { Btn } from '@/ui/Btn';
import { Mascot } from '@/ui/Mascot';
import { Appear } from '@/ui/motion';
import { Screen } from '@/ui/Onboarding';
import { colors, fonts } from '@/ui/theme';

// L'entrée commence quand le logo du lancement (LaunchSplash) s'efface.
const START = 520;

/** 01 · Splash */
export default function Splash() {
  const { onboarded, ready } = usePreferences();
  const { me, ready: meReady } = useMe();
  // Compte obligatoire : la connexion d'abord, puis la présentation (première fois) ou l'accueil.
  // Déjà connecté et présentation vue : pas d'écran « Commencer », on entre directement dans l'app.
  const back = ready && meReady && Boolean(me.session) && onboarded;
  useEffect(() => {
    if (back) router.replace('/accueil');
  }, [back]);
  const start = () => router[me.session && onboarded ? 'replace' : 'push'](!me.session ? '/connexion' : onboarded ? '/accueil' : '/onboarding/valeur');
  // Pendant la redirection : seulement le fond, sans refaire apparaître le logo ni le bouton.
  if (back) return <Screen background={colors.brun}><StatusBar style="light" /></Screen>;
  return (
    <Screen background={colors.brun}>
      <StatusBar style="light" />
      <View style={styles.center}>
        {/* Le halo et la mascotte apparaissent, puis le nom et le slogan arrivent. */}
        <Appear from={0} duration={360} delay={START}>
          <View style={styles.halo}>
            <Mascot mood="content" size={200} />
          </View>
        </Appear>
        <Appear delay={START + 360}>
          <Text accessibilityRole="header" style={styles.logo}>
            Porc<Text style={{ color: colors.orangeClair }}>Hub</Text>
          </Text>
        </Appear>
        <Appear delay={START + 470}>
          <Text style={styles.slogan}>{"Le porc à Abidjan, c'est ici !"}</Text>
        </Appear>
      </View>
      <Appear delay={START + 580}>
        <Btn label="Commencer" disabled={!ready || !meReady} onPress={start} />
      </Appear>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18, paddingVertical: 24 },
  halo: { width: 250, height: 250, borderRadius: 99, backgroundColor: colors.orange, alignItems: 'center', justifyContent: 'center' },
  logo: { fontFamily: fonts.display, fontSize: 56, color: colors.creme },
  slogan: { fontFamily: fonts.displayMedium, fontSize: 20, color: colors.creme, textAlign: 'center' },
});
