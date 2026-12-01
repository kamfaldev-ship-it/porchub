import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { back } from '@/nav';
import { ErrorScreen } from '@/states/ErrorScreen';
import { OfflineScreen } from '@/states/Offline';
import { PREVIEW } from '@/states/preview';
import { Btn } from '@/ui/Btn';
import { Loading } from '@/ui/Loading';
import { BackButton, Screen, text } from '@/ui/Onboarding';

type Preview = 'hors-connexion' | 'chargement' | 'erreur' | null;

/** Aperçu des écrans difficiles à provoquer. Réservé au développement. */
export default function Etats() {
  const [view, setView] = useState<Preview>(null);
  const close = () => setView(null);
  if (!PREVIEW) return <Redirect href="/accueil" />;
  if (view === 'hors-connexion') return <OfflineScreen retry={() => { close(); return false; }} />;
  if (view === 'erreur') return <ErrorScreen code="E-APERCU" onRetry={close} />;
  if (view === 'chargement')
    return (
      <SafeAreaProvider>
        <Loading />
        <View style={styles.float}>
          <Btn label="Fermer l’aperçu" kind="dark" onPress={close} />
        </View>
      </SafeAreaProvider>
    );
  return (
    <Screen>
      <BackButton onPress={() => (router.canGoBack() ? router.back() : back('/profil'))} />
      <Text accessibilityRole="header" style={[text.title, { marginTop: 16 }]}>Écrans d’état</Text>
      <Text style={text.body}>Aperçu réservé au développement.</Text>
      <View style={{ gap: 10 }}>
        <Btn label="22 · Hors connexion" kind="outline" block onPress={() => setView('hors-connexion')} />
        <Btn label="23 · Localisation refusée" kind="outline" block onPress={() => router.push('/localisation-refusee')} />
        <Btn label="24 · Chargement" kind="outline" block onPress={() => setView('chargement')} />
        <Btn label="25 · Erreur" kind="outline" block onPress={() => setView('erreur')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  float: { position: 'absolute', left: 0, right: 0, bottom: 110 },
});
