import { Redirect, router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAlerts } from '@/state/alerts';
import { Btn } from '@/ui/Btn';
import { Icon } from '@/ui/Icon';
import { Mascot } from '@/ui/Mascot';
import { BackButton, Dots, Screen, text } from '@/ui/Onboarding';
import { colors } from '@/ui/theme';

/** 03 bis · Notifications : proposées pendant la présentation, la personne choisit. */
export default function NotificationsOnboarding() {
  const { supported, on, setOn } = useAlerts();
  // Décidé à l'arrivée : impossibles sur cet appareil, il n'y a rien à demander. Déjà activées (autorisation déjà donnée sur ce téléphone,
  // ou allumées d'office) : l'écran reste, pour que la personne le sache, et ne demande plus qu'à continuer.
  const [skip] = useState(() => !supported);
  const [already] = useState(() => on);
  const [asking, setAsking] = useState(false);
  const busy = useRef(false); // bloque le double toucher avant le nouveau rendu
  const next = () => router.push('/onboarding/commune');

  if (skip) return <Redirect href="/onboarding/commune" />;

  const ask = async () => {
    if (busy.current) return;
    busy.current = true;
    setAsking(true);
    try {
      // Demande l'autorisation du téléphone, puis allume les alertes et enregistre le téléphone pour le push.
      await setOn(true);
    } finally {
      busy.current = false;
      setAsking(false);
    }
    // Refus ou panne : les notifications sont facultatives, on continue ; le profil permet de réessayer.
    next();
  };

  return (
    <Screen>
      <BackButton onPress={() => router.back()} />
      <View style={styles.center}>
        <View style={styles.circle}>
          <Mascot mood="content" size={190} live />
          <View style={styles.bell}>
            <Icon name="bell" size={24} />
          </View>
        </View>
      </View>
      <Text accessibilityRole="header" style={text.title}>Ne rate rien.</Text>
      <Text style={text.body}>
        {already
          ? 'Les notifications sont déjà activées sur ce téléphone : nouveau spot dans ta commune, offre du jour, nouvelle vidéo d’un favori, réponse à ton avis. Tu pourras les couper depuis ton profil.'
          : 'Nouveau spot dans ta commune, offre du jour ou nouvelle vidéo d’un favori, réponse à ton avis : on te prévient, même quand l’application est fermée.'}
      </Text>
      <Dots index={2} />
      <View style={{ gap: 6 }}>
        {already ? (
          <Btn label="Continuer" block onPress={next} />
        ) : (
          <>
            <Btn label="Activer les notifications" icon="bell" block disabled={asking} onPress={ask} />
            <Btn label="Pas maintenant" kind="ghost" block disabled={asking} onPress={next} />
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 16 },
  circle: { width: 300, height: 300, maxWidth: '100%', borderRadius: 99, backgroundColor: colors.peche, alignItems: 'center', justifyContent: 'center' },
  bell: { position: 'absolute', right: 48, top: 44, width: 48, height: 48, borderRadius: 99, backgroundColor: colors.orange, borderWidth: 4, borderColor: colors.blanc, alignItems: 'center', justifyContent: 'center' },
});
