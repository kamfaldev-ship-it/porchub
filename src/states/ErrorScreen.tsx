import { StyleSheet, Text, View } from 'react-native';
import { Btn } from '@/ui/Btn';
import { Mascot } from '@/ui/Mascot';
import { Screen } from '@/ui/Onboarding';
import { Toast, useToast } from '@/ui/Toast';
import { colors, fonts } from '@/ui/theme';

/** Code court et stable pour un même message, à communiquer au support. */
export function errorCode(message: string) {
  let hash = 0;
  for (const c of message) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return `E-${hash.toString(36).toUpperCase().padStart(6, '0').slice(-6)}`;
}

/** 25 · Erreur */
export function ErrorScreen({ code, onRetry }: { code: string; onRetry: () => void }) {
  const toast = useToast();
  return (
    <Screen>
      <View style={styles.center}>
        <Mascot mood="triste" size={210} live />
        <Text accessibilityRole="header" style={styles.title}>Oups, ça a brûlé.</Text>
        <Text style={styles.text}>Un problème est survenu de notre côté. Réessaie dans un instant.</Text>
        <Text style={styles.code}>Code : {code}</Text>
      </View>
      <View style={{ gap: 6 }}>
        <Toast message={toast.message} />
        <Btn label="Réessayer" icon="refresh" block onPress={onRetry} />
        <Btn label="Signaler le problème" kind="ghost" block onPress={() => toast.show('Mode test : rien n’est envoyé. Note le code affiché.')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  title: { fontFamily: fonts.display, fontSize: 32, lineHeight: 36, color: colors.brun, textAlign: 'center' },
  text: { fontFamily: fonts.text, fontSize: 16, lineHeight: 24, color: colors.brunDoux, textAlign: 'center' },
  code: { fontFamily: fonts.textSemi, fontSize: 13, color: colors.taupe },
});
