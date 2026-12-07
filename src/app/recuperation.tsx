import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, Text, View } from 'react-native';
import { auth } from '@/auth';
import { checkCodes, DigitsField, openSupport, PhoneField, TextLink, useAction } from '@/auth/credentials';
import { isValidPhone, phoneDigits, signIn } from '@/data/me';
import { useMe } from '@/state/me';
import { usePreferences } from '@/state/preferences';
import { Btn } from '@/ui/Btn';
import { BackButton, Screen, text } from '@/ui/Onboarding';
import { colors, fonts } from '@/ui/theme';

/**
 * Récupérer son compte (nouveau téléphone, ou code vendeur oublié) avec le code à 6 chiffres donné par l'équipe.
 * Pour un compte vendeur, on choisit aussi un nouveau code à 4 chiffres.
 */
export default function Recuperation() {
  const params = useLocalSearchParams<{ numero?: string; equipe?: string }>();
  const team = params.equipe === '1';
  const { apply } = useMe();
  const { onboarded } = usePreferences();
  const [phone, setPhone] = useState(() => phoneDigits(params.numero ?? ''));
  const [recup, setRecup] = useState('');
  const [vendor, setVendor] = useState(team);
  const [code, setCode] = useState('');
  const [again, setAgain] = useState('');
  const { busy, error, raison, run, clear } = useAction();
  const edit = (set: (v: string) => void) => (v: string) => { set(v); clear(); };
  // Le serveur dit si c'est un compte vendeur : on demande alors le nouveau code.
  const askCode = vendor || raison === 'code-requis';

  const submit = () =>
    run(
      (isValidPhone(phone) ? null : 'Entre un numéro à 10 chiffres qui commence par 0.') ??
        (/^\d{6}$/.test(recup) ? null : 'Le code de récupération a 6 chiffres.') ??
        (askCode ? checkCodes(code, again) : null),
      async () => {
        const result = await auth().recuperer(phone, recup, askCode ? code : undefined);
        if (!result.ok && result.raison === 'code-requis') setVendor(true);
        return result;
      },
      () => {
        apply((m) => signIn(m, phone));
        router.replace(team ? '/admin' : askCode ? '/vendeur/mon-spot' : onboarded ? '/accueil' : '/onboarding/valeur');
      },
    );

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.creme }}>
      <Screen>
        <BackButton onPress={() => (router.canGoBack() ? router.back() : router.replace('/connexion'))} />
        <Text accessibilityRole="header" style={[text.title, { fontSize: 30, lineHeight: 34, marginTop: 16 }]}>Récupérer mon compte.</Text>
        <Text style={[text.body, { fontSize: 16, lineHeight: 24 }]}>Nouveau téléphone ou code oublié ? L’équipe PorcHub t’envoie un code à 6 chiffres sur WhatsApp, valable 24 heures.</Text>
        <View style={styles.fields}>
          <PhoneField label="Ton numéro WhatsApp" value={phone} onChange={edit(setPhone)} />
          <DigitsField label="Code de récupération" length={6} value={recup} onChange={edit(setRecup)} />
          {askCode && (
            <>
              <DigitsField label="Nouveau code vendeur à 4 chiffres" value={code} onChange={edit(setCode)} />
              <DigitsField label="Confirme ton nouveau code" value={again} onChange={edit(setAgain)} onSubmit={() => { void submit(); }} />
            </>
          )}
        </View>
        {!askCode && <TextLink label="Je tiens un spot ou je fais partie de l’équipe" onPress={() => setVendor(true)} />}
        {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        <View style={{ flex: 1, minHeight: 20 }} />
        <Btn label={busy ? 'Un instant…' : 'Récupérer mon compte'} block disabled={busy} onPress={() => { void submit(); }} />
        <TextLink label="Je n’ai pas de code : écrire à l’équipe" onPress={() => openSupport(`je voudrais récupérer mon compte, mon numéro est le ${phone || '…'}.`)} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fields: { gap: 14 },
  error: { fontFamily: fonts.textBold, fontSize: 14, lineHeight: 20, color: colors.rougeFonce, marginTop: 12 },
});
