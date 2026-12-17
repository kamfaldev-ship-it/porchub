import { Href, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, Text, View } from 'react-native';
import { auth } from '@/auth';
import type { Result } from '@/auth/backend';
import { isPublicPath } from '@/auth/LoginGate';
import { checkName, checkOtp, checkPhones, CodeStep, ModeSwitch, NameField, openSupport, PhoneField, TextLink, useAction, useCooldown } from '@/auth/credentials';
import { isValidPhone, Me, signIn } from '@/data/me';
import { useMe } from '@/state/me';
import { usePreferences } from '@/state/preferences';
import { Btn } from '@/ui/Btn';
import { Mascot } from '@/ui/Mascot';
import { Screen, text } from '@/ui/Onboarding';
import { colors, fonts } from '@/ui/theme';

/**
 * 16 · Connexion des clients, obligatoire pour utiliser l'app : prénom + numéro WhatsApp saisi deux fois.
 * Pas de mot de passe : le compte est tenu par ce téléphone, et on reste connecté.
 * À la création d'un compte, quand le serveur le demande (interrupteur `otp_inscription`), un code à 6 chiffres
 * arrive sur WhatsApp : on l'entre pour prouver le numéro (étape « code »).
 */
export default function Connexion() {
  const { avis, suite, mode } = useLocalSearchParams<{ avis?: string; suite?: string; mode?: string }>();
  const [login, setLogin] = useState(mode === 'connexion');
  const { apply } = useMe();
  const { onboarded, update } = usePreferences();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [again, setAgain] = useState('');
  const [etape, setEtape] = useState<'infos' | 'code'>('infos');
  const [otp, setOtp] = useState('');
  const { left, start } = useCooldown();
  const { busy, error, raison, run, clear } = useAction();

  /** `fresh` : le compte vient d'être créé. La présentation (position, notifications, commune) est faite pour chaque nouveau compte, même sur un téléphone qui l'a déjà vue. */
  const done = (extra: (m: Me) => Me, fresh = false) => () => {
    apply(extra);
    if (fresh) update({ onboarded: false }); // si on quitte en route, l'application reprend la présentation
    if (avis) return router.replace({ pathname: '/spot/[id]/avis', params: { id: avis } });
    // La page demandée, sauf l'accueil : la première fois, la présentation passe avant.
    // Un nouveau compte fait d'abord la présentation : la page mémorisée par le garde de connexion ne passe pas avant,
    // sauf un lien vers un spot (la personne est venue pour lui ; la présentation reprendra au prochain lancement).
    if ((!fresh || suite?.startsWith('/spot/')) && suite && suite !== '/accueil' && suite.startsWith('/') && !isPublicPath(suite)) return router.replace(suite as Href);
    router.replace(onboarded && !fresh ? '/accueil' : '/onboarding/valeur');
  };
  /** Compte à créer : si le serveur veut un code, on le demande sur WhatsApp et on passe à l'étape « code ». */
  const creer = async (code?: string): Promise<Result> => {
    const r = code ? await auth().client(phone, name.trim(), code) : await auth().client(phone, name.trim());
    if (r.ok || r.raison !== 'code-whatsapp') return r;
    const envoi = await auth().demanderCode(phone, 'creation');
    if (!envoi.ok) return envoi;
    if (!envoi.envoye) return auth().client(phone, name.trim());
    setOtp('');
    setEtape('code');
    start();
    return { ok: false, message: '', raison: 'code-whatsapp' }; // pas une erreur : message vide, rien ne s'affiche
  };
  const finish = done((m) => ({ ...signIn(m, phone), names: { ...m.names, [phone]: name.trim() } }), true);
  const submit = () =>
    etape === 'code'
      ? run(checkOtp(otp), () => creer(otp), finish)
      : login
        ? run(isValidPhone(phone) ? null : 'Entre un numéro à 10 chiffres qui commence par 0.', () => auth().clientConnexion(phone), done((m) => signIn(m, phone)))
        : run(checkName(name) ?? checkPhones(phone, again), () => creer(), finish);
  const resend = () =>
    run(null, async () => {
      const envoi = await auth().demanderCode(phone, 'creation');
      if (envoi.ok) { setOtp(''); start(); return { ok: false, message: '', raison: 'code-whatsapp' }; }
      return envoi;
    }, () => {});
  const edit = (set: (v: string) => void) => (v: string) => { set(v); clear(); };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.creme }}>
      <Screen>
        <View style={styles.mascot}>
          <Mascot mood="content" size={120} />
        </View>
        <Text accessibilityRole="header" style={[text.title, { fontSize: 32, lineHeight: 36 }]}>{etape === 'code' ? 'Vérifie ton numéro.' : login ? 'Content de te revoir.' : 'Bienvenue sur PorcHub.'}</Text>
        {etape === 'infos' && (
          <>
            <Text style={[text.body, { fontSize: 16, lineHeight: 24 }]}>
              {login ? 'Entre ton numéro : on retrouve ton compte et tu es connecté. Pas de mot de passe.' : 'Ton prénom et ton numéro WhatsApp, et c’est presque fini. Pas de mot de passe : tu restes connecté.'}
            </Text>
            <View style={{ marginTop: 16 }}><ModeSwitch login={login} onChange={(v) => { setLogin(v); clear(); }} /></View>
          </>
        )}

        <View style={styles.fields}>
          {etape === 'code' ? (
            <CodeStep phone={phone} otp={otp} onChange={edit(setOtp)} onSubmit={() => { void submit(); }} left={left} onResend={() => { void resend(); }} busy={busy} onBack={() => { setEtape('infos'); setOtp(''); clear(); }} />
          ) : login ? (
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
        {etape === 'infos' && raison === 'vendeur' && (
          <TextLink label="Me connecter avec mon code" onPress={() => router.push({ pathname: '/vendeur/compte', params: { mode: 'connexion', numero: phone } })} />
        )}
        {etape === 'infos' && raison === 'autre-telephone' && (
          <>
            {login && <TextLink label="Créer mon compte" onPress={() => { setLogin(false); clear(); }} />}
            {login && <TextLink label="Je suis vendeur : me connecter avec mon code" onPress={() => router.push({ pathname: '/vendeur/compte', params: { mode: 'connexion', numero: phone } })} />}
            <TextLink label="J’ai un code de récupération" onPress={() => router.push({ pathname: '/recuperation', params: { numero: phone } })} />
            <TextLink label="Demander un code à l’équipe" onPress={() => openSupport(`je change de téléphone, mon numéro PorcHub est le ${phone}.`)} />
          </>
        )}

        <View style={{ flex: 1, minHeight: 20 }} />
        {!auth().online && <Text style={styles.test}>Mode test : rien ne part au serveur.</Text>}
        <Btn label={busy ? 'Un instant…' : etape === 'code' ? 'Valider le code' : login ? 'Me connecter' : 'C’est parti'} block disabled={busy} onPress={() => { void submit(); }} />
        {etape === 'infos' && <TextLink label="Tu tiens un spot ? Espace vendeur" disabled={busy} onPress={() => router.push('/vendeur/compte')} />}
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
