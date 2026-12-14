import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Btn } from '@/ui/Btn';
import { Icon } from '@/ui/Icon';
import { Mascot } from '@/ui/Mascot';
import { BackButton, Dots, Screen, text } from '@/ui/Onboarding';
import { colors } from '@/ui/theme';

/** 03 · Localisation */
export default function Localisation() {
  const [asking, setAsking] = useState(false);
  const busy = useRef(false); // bloque le double toucher avant le nouveau rendu
  const next = () => router.push('/onboarding/notifications');

  const ask = async () => {
    if (busy.current) return;
    busy.current = true;
    setAsking(true);
    try {
      await Location.requestForegroundPermissionsAsync();
    } catch {
      // La position est facultative : on continue avec les notifications.
    } finally {
      busy.current = false;
      setAsking(false);
    }
    next();
  };

  return (
    <Screen>
      <BackButton onPress={() => router.back()} />
      <View style={styles.center}>
        <View style={styles.circle}>
          <View style={styles.ring} />
          <Mascot mood="surpris" size={190} live />
          <View style={styles.pin}>
            <Icon name="pin" size={24} />
          </View>
        </View>
      </View>
      <Text accessibilityRole="header" style={text.title}>Dis-nous où tu es.</Text>
      <Text style={text.body}>Avec ta position, on te montre les spots les plus proches et le chemin pour y aller. Elle sert seulement à trier les résultats.</Text>
      <Dots index={1} />
      <View style={{ gap: 6 }}>
        <Btn label="Activer ma position" icon="pin" block disabled={asking} onPress={ask} />
        <Btn label="Plus tard" kind="ghost" block disabled={asking} onPress={next} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 16 },
  circle: { width: 300, height: 300, maxWidth: '100%', borderRadius: 99, backgroundColor: colors.lagune, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 210, height: 210, borderRadius: 999, borderWidth: 3, borderStyle: 'dashed', borderColor: colors.blanc },
  pin: { position: 'absolute', right: 48, top: 44, width: 48, height: 48, borderRadius: 99, backgroundColor: colors.orange, borderWidth: 4, borderColor: colors.blanc, alignItems: 'center', justifyContent: 'center' },
});
