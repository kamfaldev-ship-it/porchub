import { router, useLocalSearchParams } from 'expo-router';
import { KeyboardAvoidingView, Pressable, StyleSheet, Text, View } from 'react-native';
import { auth } from '@/auth';
import { CredentialFields, useCredentials } from '@/auth/credentials';
import { back, goTo } from '@/nav';
import { Btn } from '@/ui/Btn';
import { Mascot } from '@/ui/Mascot';
import { BackButton, Screen, text } from '@/ui/Onboarding';
import { colors, fonts } from '@/ui/theme';

/** 16 · Connexion et inscription par numéro de téléphone et mot de passe */
export default function Connexion() {
  const { avis } = useLocalSearchParams<{ avis?: string }>();
  const leave = () => (router.canGoBack() ? router.back() : back('/profil'));
  const { signing, busy, error, switchMode, send, fields } = useCredentials('connexion', () => {
    if (!avis) return goTo('/profil');
    router.replace({ pathname: '/spot/[id]/avis', params: { id: avis } });
  });

  const label = busy ? 'Un instant…' : signing ? 'Créer mon compte' : 'Se connecter';

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.creme }}>
      <Screen>
        <View style={styles.top}>
          <BackButton onPress={leave} />
          <Pressable accessibilityRole="button" accessibilityLabel="Plus tard" onPress={leave} style={styles.later}>
            <Text style={styles.link}>Plus tard</Text>
          </Pressable>
        </View>
        <View style={styles.mascot}>
          <Mascot mood="content" size={signing ? 100 : 150} />
        </View>
        <Text accessibilityRole="header" style={[text.title, { fontSize: 32, lineHeight: 36 }]}>{signing ? 'Crée ton compte.' : 'Connecte-toi avec ton numéro.'}</Text>
        <Text style={[text.body, { fontSize: 16, lineHeight: 24 }]}>{signing ? 'Ton numéro et un mot de passe suffisent.' : 'Avec ton numéro et ton mot de passe.'}</Text>

        <CredentialFields {...fields} />
        {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}

        <View style={{ flex: 1, minHeight: 20 }} />
        {!auth().online && <Text style={styles.test}>Mode test : le compte reste sur ce téléphone, le mot de passe n’est pas vérifié.</Text>}
        <Btn label={label} block disabled={busy} onPress={() => { void send(); }} />
        <Pressable accessibilityRole="button" accessibilityLabel={signing ? 'J’ai déjà un compte' : 'Créer un compte'} disabled={busy} onPress={switchMode} style={styles.switch}>
          <Text style={styles.link}>{signing ? 'J’ai déjà un compte' : 'Créer un compte'}</Text>
        </Pressable>
        <Text style={styles.legal}>En continuant, tu acceptes les conditions d’utilisation et la politique de confidentialité.</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Lire les conditions" onPress={() => router.push('/conditions')} style={styles.read}>
          <Text style={styles.linkSmall}>Lire les conditions</Text>
        </Pressable>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  later: { minHeight: 44, minWidth: 64, alignItems: 'flex-end', justifyContent: 'center', paddingHorizontal: 8 },
  link: { fontFamily: fonts.textBold, fontSize: 16, color: colors.orangeFonce },
  mascot: { alignItems: 'center', marginTop: 20, marginBottom: 16 },
  linkSmall: { fontFamily: fonts.textBold, fontSize: 14, color: colors.orangeFonce },
  switch: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  error: { fontFamily: fonts.textBold, fontSize: 14, color: colors.rougeFonce, marginTop: 8 },
  test: { fontFamily: fonts.textBold, fontSize: 13, color: colors.orangeFonce, textAlign: 'center', marginBottom: 8 },
  legal: { fontFamily: fonts.text, fontSize: 14, lineHeight: 21, color: colors.taupe, textAlign: 'center' },
  read: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
