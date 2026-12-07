import { Href, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, Text, View } from 'react-native';
import { auth } from '@/auth';
import { isPublicPath } from '@/auth/LoginGate';
import { checkName, checkPhones, ModeSwitch, NameField, openSupport, PhoneField, TextLink, useAction } from '@/auth/credentials';
import { isValidPhone, Me, signIn } from '@/data/me';
import { useMe } from '@/state/me';
import { usePreferences } from '@/state/preferences';
import { Btn } from '@/ui/Btn';
import { Mascot } from '@/ui/Mascot';
import { Screen, text } from '@/ui/Onboarding';
import { colors, fonts } from '@/ui/theme';

/**
 * 16 · Connexion des clients, obligatoire pour utiliser l'app : prénom + numéro WhatsApp saisi deux fois.
 * Pas de mot de passe, pas de code : le compte est tenu par ce téléphone, et on reste connecté.
 */
export default function Connexion() {
  const { avis, suite, mode } = useLocalSearchParams<{ avis?: string; suite?: string; mode?: string }>();
  const [login, setLogin] = useState(mode === 'connexion');
  const { apply } = useMe();
  const { onboarded } = usePreferences();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [again, setAgain] = useState('');
  const { busy, error, raison, run, clear } = useAction();

  const done = (extra: (m: Me) => Me) => () => {
    apply(extra);
    if (avis) return router.replace({ pathname: '/spot/[id]/avis', params: { id: avis } });
    // La page demandée, sauf l'accueil : la première fois, la présentation passe avant.
    if (suite && suite !== '/accueil' && suite.startsWith('/') && !isPublicPath(suite)) return router.replace(suite as Href);
    router.replace(onboarded ? '/accueil' : '/onboarding/valeur');
  };
  const submit = () =>
    login
      ? run(isValidPhone(phone) ? null : 'Entre un numéro à 10 chiffres qui commence par 0.', () => auth().clientConnexion(phone), done((m) => signIn(m, phone)))
      : run(
          checkName(name) ?? checkPhones(phone, again),
          () => auth().client(phone, name.trim()),
          done((m) => ({ ...signIn(m, phone), names: { ...m.names, [phone]: name.trim() } })),
        );
  const edit = (set: (v: string) => void) => (v: string) => { set(v); clear(); };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.creme }}>
      <Screen>
        <View style={styles.mascot}>
          <Mascot mood="content" size={120} />
        </View>
        <Text accessibilityRole="header" style={[text.title, { fontSize: 32, lineHeight: 36 }]}>{login ? 'Content de te revoir.' : 'Bienvenue sur PorcHub.'}</Text>
        <Text style={[text.body, { fontSize: 16, lineHeight: 24 }]}>
          {login ? 'Entre ton numéro : on retrouve ton compte et tu es connecté. Pas de mot de passe.' : 'Ton prénom et ton numéro WhatsApp, et c’est fini. Pas de mot de passe : tu restes connecté.'}
        </Text>
        <View style={{ marginTop: 16 }}><ModeSwitch login={login} onChange={(v) => { setLogin(v); clear(); }} /></View>

        <View style={styles.fields}>
          {login ? (
            <PhoneField label="Ton numéro WhatsApp" value={phone} onChange={edit(setPhone)} onSubmit={() => { void submit(); }} />
          ) : (
            <>
              <NameField value={name} onChange={edit(setName)} />
              <PhoneField label="Ton numéro WhatsApp" value={phone} onChange={edit(setPhone)} />
              <PhoneField label="Confirme ton numéro WhatsApp" value={again} onChange={edit(setAgain)} onSubmit={() => { void submit(); }} hint="Tape-le une deuxième fois, pour être sûr qu’il est juste." />
            </>
          )}
        </View>

        {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        {raison === 'vendeur' && (
          <TextLink label="Me connecter avec mon code" onPress={() => router.push({ pathname: '/vendeur/compte', params: { mode: 'connexion', numero: phone } })} />
        )}
        {raison === 'autre-telephone' && (
          <>
            {login && <TextLink label="Créer mon compte" onPress={() => { setLogin(false); clear(); }} />}
            {login && <TextLink label="Je suis vendeur : me connecter avec mon code" onPress={() => router.push({ pathname: '/vendeur/compte', params: { mode: 'connexion', numero: phone } })} />}
            <TextLink label="J’ai un code de récupération" onPress={() => router.push({ pathname: '/recuperation', params: { numero: phone } })} />
            <TextLink label="Demander un code à l’équipe" onPress={() => openSupport(`je change de téléphone, mon numéro PorcHub est le ${phone}.`)} />
          </>
        )}

        <View style={{ flex: 1, minHeight: 20 }} />
        {!auth().online && <Text style={styles.test}>Mode test : rien ne part au serveur.</Text>}
        <Btn label={busy ? 'Un instant…' : login ? 'Me connecter' : 'C’est parti'} block disabled={busy} onPress={() => { void submit(); }} />
        <TextLink label="Tu tiens un spot ? Espace vendeur" disabled={busy} onPress={() => router.push('/vendeur/compte')} />
        <Text style={styles.legal}>En continuant, tu acceptes les conditions d’utilisation et la politique de confidentialité.</Text>
        <TextLink label="Lire les conditions" onPress={() => router.push('/conditions')} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  mascot: { alignItems: 'center', marginTop: 8, marginBottom: 12 },
  fields: { gap: 14 },
  error: { fontFamily: fonts.textBold, fontSize: 14, lineHeight: 20, color: colors.rougeFonce, marginTop: 12 },
  test: { fontFamily: fonts.textBold, fontSize: 13, color: colors.orangeFonce, textAlign: 'center', marginBottom: 8 },
  legal: { fontFamily: fonts.text, fontSize: 13, lineHeight: 19, color: colors.taupe, textAlign: 'center' },
});
