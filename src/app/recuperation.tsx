import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, Text, View } from 'react-native';
import { auth } from '@/auth';
import { checkCodes, checkOtp, CodeStep, DigitsField, openSupport, PhoneField, TextLink, useAction, useCooldown } from '@/auth/credentials';
import { isValidPhone, phoneDigits, signIn } from '@/data/me';
import { useMe } from '@/state/me';
import { usePreferences } from '@/state/preferences';
import { Btn } from '@/ui/Btn';
import { BackButton, Screen, text } from '@/ui/Onboarding';
import { colors, fonts } from '@/ui/theme';

/**
 * Récupérer son compte (nouveau téléphone, ou code vendeur oublié). Quand le code WhatsApp est en service, on le reçoit
 * tout de suite sur WhatsApp (6 chiffres, 10 minutes) ; sinon, ou en secours, c'est le code à 6 chiffres donné par
 * l'équipe. Pour un compte vendeur, on choisit aussi un nouveau code à 4 chiffres.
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
  // Code WhatsApp : en service sur le serveur ? Demandé ? (l'équipe passe toujours par le code de l'équipe)
  const [actif, setActif] = useState(false);
  const [parEquipe, setParEquipe] = useState(false);
  const [envoye, setEnvoye] = useState(false);
  const { left, start } = useCooldown();
  useEffect(() => {
    if (team) return;
    let alive = true;
    auth().codeWhatsappActif().then((v) => { if (alive) setActif(v); });
    return () => { alive = false; };
  }, [team]);
  const via = actif && !team && !parEquipe ? 'whatsapp' : 'equipe';
  const edit = (set: (v: string) => void) => (v: string) => { set(v); clear(); };
  // Le serveur dit si c'est un compte vendeur : on demande alors le nouveau code.
  const askCode = vendor || raison === 'code-requis';

  /** Demande (ou redemande) le code sur WhatsApp. Pas une erreur quand il est parti : message vide. */
  const envoyer = () =>
    run(
      isValidPhone(phone) ? null : 'Entre un numéro à 10 chiffres qui commence par 0.',
      async () => {
        const envoi = await auth().demanderCode(phone, 'recuperation');
        if (!envoi.ok) return envoi;
        if (!envoi.envoye) {
          setActif(false);
          return { ok: false, message: 'Le code WhatsApp n’est pas disponible pour le moment. Utilise un code de l’équipe.' };
        }
        setRecup('');
        setEnvoye(true);
        start();
        return { ok: false, message: '', raison: 'code-whatsapp' };
      },
      () => {},
    );

  const submit = () =>
    run(
      (isValidPhone(phone) ? null : 'Entre un numéro à 10 chiffres qui commence par 0.') ??
        (via === 'whatsapp' ? checkOtp(recup) : /^\d{6}$/.test(recup) ? null : 'Le code de récupération a 6 chiffres.') ??
        (askCode ? checkCodes(code, again) : null),
      async () => {
        const result = via === 'whatsapp' ? await auth().recuperer(phone, recup, askCode ? code : undefined, 'whatsapp') : await auth().recuperer(phone, recup, askCode ? code : undefined);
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
        <Text style={[text.body, { fontSize: 16, lineHeight: 24 }]}>
          {via === 'whatsapp'
            ? 'Nouveau téléphone ou code oublié ? On t’envoie tout de suite un code à 6 chiffres sur WhatsApp.'
            : 'Nouveau téléphone ou code oublié ? L’équipe PorcHub t’envoie un code à 6 chiffres sur WhatsApp, valable 24 heures.'}
        </Text>
        <View style={styles.fields}>
          {via === 'whatsapp' && envoye ? (
            <CodeStep phone={phone} otp={recup} onChange={edit(setRecup)} onSubmit={() => { void submit(); }} left={left} onResend={() => { void envoyer(); }} busy={busy} onBack={() => { setEnvoye(false); setRecup(''); clear(); }} />
          ) : (
            <>
              <PhoneField label="Ton numéro WhatsApp" value={phone} onChange={edit(setPhone)} onSubmit={via === 'whatsapp' ? () => { void envoyer(); } : undefined} />
              {via === 'equipe' && <DigitsField label="Code de récupération" length={6} value={recup} onChange={edit(setRecup)} />}
            </>
          )}
          {(via === 'equipe' || envoye) && askCode && (
            <>
              <DigitsField label="Nouveau code vendeur à 4 chiffres" value={code} onChange={edit(setCode)} />
              <DigitsField label="Confirme ton nouveau code" value={again} onChange={edit(setAgain)} onSubmit={() => { void submit(); }} />
            </>
          )}
        </View>
        {!askCode && via === 'equipe' && <TextLink label="Je tiens un spot ou je fais partie de l’équipe" onPress={() => setVendor(true)} />}
        {actif && !team && via === 'equipe' && <TextLink label="Recevoir un code sur WhatsApp" onPress={() => { setParEquipe(false); clear(); }} />}
        {via === 'whatsapp' && !envoye && <TextLink label="J’ai un code de l’équipe" onPress={() => { setParEquipe(true); clear(); }} />}
        {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        <View style={{ flex: 1, minHeight: 20 }} />
        <Btn
          label={busy ? 'Un instant…' : via === 'whatsapp' && !envoye ? 'Recevoir le code sur WhatsApp' : 'Récupérer mon compte'}
          block
          disabled={busy}
          onPress={() => { void (via === 'whatsapp' && !envoye ? envoyer() : submit()); }}
        />
        <TextLink label="Je n’ai pas de code : écrire à l’équipe" onPress={() => openSupport(`je voudrais récupérer mon compte, mon numéro est le ${phone || '…'}.`)} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fields: { gap: 14 },
  error: { fontFamily: fonts.textBold, fontSize: 14, lineHeight: 20, color: colors.rougeFonce, marginTop: 12 },
});
