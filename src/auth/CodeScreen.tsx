import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { fullPhone } from '@/data/me';
import { Btn } from '@/ui/Btn';
import { Mascot } from '@/ui/Mascot';
import { BackButton, Screen, text } from '@/ui/Onboarding';
import { colors, fonts } from '@/ui/theme';

const LENGTH = 6;
const DELAY = 60;

type Props = {
  phone: string;
  onBack: () => void;
  onValidate: (code: string) => void;
  onResend: () => void;
};

/**
 * 17 · Code reçu par SMS.
 * Mis de côté pendant la phase sans SMS : aucune route ne l'affiche. À rebrancher avec le fournisseur SMS.
 */
export function CodeScreen({ phone, onBack, onValidate, onResend }: Props) {
  const [code, setCode] = useState('');
  const [wait, setWait] = useState(DELAY);

  useEffect(() => {
    if (wait === 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const validate = () => {
    if (code.length === LENGTH) onValidate(code);
  };

  const resend = () => {
    setWait(DELAY);
    onResend();
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.creme }}>
      <Screen>
        <BackButton onPress={onBack} />
        <View style={styles.mascot}>
          <Mascot mood="surpris" size={130} live />
        </View>
        <Text accessibilityRole="header" style={[text.title, { fontSize: 32, lineHeight: 36 }]}>Entre le code reçu.</Text>
        <Text style={[text.body, { fontSize: 16, lineHeight: 24 }]}>Code envoyé par SMS au {fullPhone(phone)}.</Text>

        <View>
          <View style={styles.boxes}>
            {Array.from({ length: LENGTH }, (_, i) => (
              <View key={i} style={[styles.box, i === code.length && styles.boxNext]}>
                <Text style={styles.digit}>{code[i] ?? ''}</Text>
              </View>
            ))}
          </View>
          {/* Champ unique et invisible par-dessus les cases : le code reçu par SMS se remplit d'un coup. */}
          <TextInput
            accessibilityLabel="Code à 6 chiffres"
            autoFocus
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="sms-otp"
            caretHidden
            value={code}
            onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, LENGTH))}
            onSubmitEditing={validate}
            style={styles.hidden}
          />
        </View>

        <View style={styles.resend}>
          {wait > 0 ? (
            <Text style={styles.wait}>Renvoyer le code dans {Math.floor(wait / 60)}:{String(wait % 60).padStart(2, '0')}</Text>
          ) : (
            <Pressable accessibilityRole="button" accessibilityLabel="Renvoyer le code" onPress={resend} style={styles.link}>
              <Text style={styles.linkText}>Renvoyer le code</Text>
            </Pressable>
          )}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Changer de numéro" onPress={onBack} style={styles.link}>
          <Text style={styles.linkText}>Changer de numéro</Text>
        </Pressable>
        <View style={{ flex: 1, minHeight: 16 }} />
        <Btn label="Valider" block disabled={code.length < LENGTH} onPress={validate} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  mascot: { alignItems: 'center', marginTop: 12, marginBottom: 16 },
  boxes: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  box: { flex: 1, maxWidth: 48, height: 60, borderRadius: 16, borderWidth: 2, borderColor: colors.sable, backgroundColor: colors.blanc, alignItems: 'center', justifyContent: 'center' },
  boxNext: { borderColor: colors.orange, boxShadow: '0px 0px 0px 4px rgba(249,106,27,0.18)' },
  digit: { fontFamily: fonts.display, fontSize: 26, color: colors.brun },
  hidden: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, opacity: 0.02, color: 'transparent', borderWidth: 0, outlineWidth: 0 },
  resend: { marginTop: 14, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  wait: { fontFamily: fonts.textSemi, fontSize: 15, color: colors.taupe },
  link: { minHeight: 48, alignSelf: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  linkText: { fontFamily: fonts.textBold, fontSize: 15, color: colors.orangeFonce },
});
