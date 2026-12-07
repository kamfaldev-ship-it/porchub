import { Href, router, Slot } from 'expo-router';
import Head from 'expo-router/head';
import { useEffect, useState } from 'react';
import { Image, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { auth } from '@/auth';
import { checkCode, DigitsField, PhoneField, TextLink, useAction } from '@/auth/credentials';
import { AdminProvider, useAdmin } from '@/admin/session';
import { Shell } from '@/admin/Shell';
import { A, Button, Empty, T } from '@/admin/ui';
import { onAlertOpened } from '@/lib/alerts';
import { getClient } from '@/lib/client';
import { Icon } from '@/ui/Icon';
import { Mascot } from '@/ui/Mascot';
import { colors, fonts } from '@/ui/theme';

const MIN_WIDTH = 1100;

/** Administration : pages web pour ordinateur, réservées à l'équipe. */
export default function AdminLayout() {
  const { width } = useWindowDimensions();
  const client = getClient();
  let content;
  if (Platform.OS !== 'web' || width < MIN_WIDTH) content = <TooSmall />;
  else if (!client)
    content = (
      <Centered>
        <Empty title="Supabase n’est pas relié." text="L’administration lit les vraies données : renseigne .env.local, puis relance le serveur." />
      </Centered>
    );
  else
    content = (
      <AdminProvider client={client}>
        <Gate />
      </AdminProvider>
    );
  return (
    <>
      <Head>
        <title>PorcHub · Administration</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      {content}
    </>
  );
}

function Gate() {
  const { status, signOut, refresh } = useAdmin();
  // Une alerte du navigateur touchée ouvre la page concernée.
  useEffect(() => onAlertOpened((data) => {
    const path = (data as { path?: unknown } | null)?.path;
    if (typeof path === 'string' && path.startsWith('/admin')) router.push(path as Href);
  }), []);

  if (status === 'loading')
    return (
      <Centered>
        <Mascot mood="endormi" size={120} />
        <Text style={T.sub}>Chargement…</Text>
      </Centered>
    );
  if (status === 'signedOut') return <Login />;
  if (status === 'refused')
    return (
      <Centered>
        <Empty title="Accès réservé à l’équipe PorcHub." text="Ce compte ne fait pas partie de l’équipe. Demande à un administrateur de t’ajouter depuis Paramètres, puis reconnecte-toi.">
          <Button label="Se déconnecter" icon="logout" kind="primary" onPress={signOut} />
        </Empty>
      </Centered>
    );
  if (status === 'error')
    return (
      <Centered>
        <Empty title="Impossible de joindre le serveur." text="Vérifie ta connexion internet, puis réessaie.">
          <Button label="Réessayer" icon="refresh" kind="primary" onPress={refresh} />
          <Button label="Se déconnecter" icon="logout" onPress={signOut} />
        </Empty>
      </Centered>
    );
  return (
    <Shell>
      <Slot />
    </Shell>
  );
}

/** 01 · Connexion admin : numéro + code à 4 chiffres, comme les vendeurs. */
function Login() {
  const { refresh } = useAdmin();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const { busy, error, run, clear } = useAction();
  const send = () =>
    run(
      (/^0\d{9}$/.test(phone) ? null : 'Entre un numéro à 10 chiffres qui commence par 0.') ?? checkCode(code),
      () => auth().vendeurConnexion(phone, code),
      () => { void refresh(); },
    );
  return (
    <View style={styles.login}>
      <View style={styles.left}>
        <Image source={require('../../../assets/images/icon.png')} accessibilityLabel="Logo PorcHub" style={styles.appIcon} />
        <Text style={styles.brand}>
          Porc<Text style={{ color: colors.orangeClair }}>Hub</Text>
        </Text>
        <Text style={styles.tagline}>Le porc à Abidjan, c’est ici !</Text>
      </View>
      <View style={styles.right}>
        <View style={{ width: 440, gap: 16 }}>
          <Text accessibilityRole="header" style={[T.h1, { fontSize: 38, lineHeight: 42 }]}>
            Content de te revoir.
          </Text>
          <Text style={[T.body, { color: colors.brunDoux, lineHeight: 24 }]}>Connecte-toi pour piloter PorcHub avec le numéro de ton compte et ton code à 4 chiffres.</Text>
          <PhoneField label="Ton numéro" value={phone} onChange={(v) => { setPhone(v); clear(); }} />
          <DigitsField label="Ton code à 4 chiffres" value={code} onChange={(v) => { setCode(v); clear(); }} onSubmit={() => void send()} />
          {error && (
            <Text accessibilityRole="alert" style={[T.body, { color: colors.rougeFonce }]}>
              {error}
            </Text>
          )}
          {!auth().online && <Text style={T.small}>Mode test : Supabase n’est pas relié.</Text>}
          <Button label="Me connecter" kind="primary" icon="chev-r" block busy={busy} onPress={() => void send()} />
          <TextLink label="Première connexion ou code oublié ? Code de récupération" onPress={() => router.push({ pathname: '/recuperation', params: { numero: phone, equipe: '1' } })} />
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
            <Icon name="lock" size={18} color={colors.taupe} />
            <Text style={[T.small, { flex: 1, lineHeight: 19 }]}>Accès réservé à l’équipe PorcHub. Chaque action est journalisée.</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

function TooSmall() {
  return (
    <Centered>
      <Mascot mood="surpris" size={130} />
      <Text accessibilityRole="header" style={[T.h1, { fontSize: 26, textAlign: 'center' }]}>
        Ouvre l’administration sur un ordinateur.
      </Text>
      <Text style={[T.body, { textAlign: 'center', color: colors.brunDoux, maxWidth: 360 }]}>
        Elle est prévue pour un grand écran (au moins {MIN_WIDTH} pixels de large). Sur téléphone, utilise l’application PorcHub.
      </Text>
      <Button label="Ouvrir l’application" kind="primary" onPress={() => router.replace('/')} />
    </Centered>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <View style={styles.centered}>{children}</View>;
}

const styles = StyleSheet.create({
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24, backgroundColor: A.page },
  login: { flex: 1, flexDirection: 'row', backgroundColor: A.page },
  left: { width: '57%', backgroundColor: colors.brun, alignItems: 'center', justifyContent: 'center', gap: 6 },
  appIcon: { width: 300, height: 300, borderRadius: 80, marginBottom: 20 },
  brand: { fontFamily: fonts.display, fontSize: 50, color: colors.creme },
  tagline: { fontFamily: fonts.display, fontSize: 19, color: A.border },
  right: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 },
});
