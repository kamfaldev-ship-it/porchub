import { router } from 'expo-router';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';
import { back } from '@/nav';
import { Btn } from '@/ui/Btn';
import { Mascot } from '@/ui/Mascot';
import { BackButton, Screen } from '@/ui/Onboarding';
import { Toast, useToast } from '@/ui/Toast';
import { colors, fonts } from '@/ui/theme';

/** 23 · Localisation refusée */
export default function LocalisationRefusee() {
  const toast = useToast();
  const unavailable = () => toast.show('Ouvre les réglages de ton téléphone pour autoriser la position.');
  const settings = () => (Platform.OS === 'web' ? unavailable() : Linking.openSettings().catch(unavailable));
  return (
    <Screen>
      <BackButton onPress={() => (router.canGoBack() ? router.back() : back())} />
      <View style={styles.center}>
        <View style={styles.circle}>
          <Mascot mood="surpris" size={190} live />
        </View>
        <Text accessibilityRole="header" style={styles.title}>On ne sait pas où tu es.</Text>
        <Text style={styles.text}>Active ta position pour voir les spots autour de toi, ou choisis ta commune.</Text>
      </View>
      <View style={{ gap: 8 }}>
        <Toast message={toast.message} />
        <Btn label="Ouvrir les réglages" icon="pin" block onPress={settings} />
        <Btn label="Choisir ma commune" kind="outline" block onPress={() => router.replace('/onboarding/commune')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingVertical: 12 },
  circle: { width: 240, height: 240, maxWidth: '100%', borderRadius: 999, backgroundColor: colors.lagune, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  title: { fontFamily: fonts.display, fontSize: 30, lineHeight: 34, color: colors.brun, textAlign: 'center' },
  text: { fontFamily: fonts.text, fontSize: 16, lineHeight: 24, color: colors.brunDoux, textAlign: 'center' },
});
