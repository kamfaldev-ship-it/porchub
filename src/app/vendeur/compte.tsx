import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { auth } from '@/auth';
import { CredentialFields, useCredentials } from '@/auth/credentials';
import { useMe } from '@/state/me';
import { colors, fonts } from '@/ui/theme';
import { Note, VendorStep, vendorText } from '@/ui/VendorStep';

/** Vendeur 02 · Numéro. Sans SMS : le même compte (numéro et mot de passe) que côté client. */
export default function CompteVendeur() {
  const { me, ready } = useMe();
  // Décidé à l'arrivée : après une connexion réussie ici, c'est le formulaire qui dirige.
  const [already, setAlready] = useState<boolean | null>(null);
  if (!ready) return <View style={{ flex: 1, backgroundColor: colors.creme }} />;
  if (already === null) setAlready(!!me.session);
  if (already) return <Redirect href="/vendeur/mon-spot" />;
  return <Formulaire />;
}

function Formulaire() {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const returning = mode === 'connexion';
  const { signing, busy, error, switchMode, send, fields } = useCredentials(returning ? 'connexion' : 'inscription', (used) => {
    // Qui revient voit son spot ; un nouveau compte commence la saisie.
    router.replace(used === 'inscription' ? '/vendeur/spot' : '/vendeur/mon-spot');
  });

  return (
    <VendorStep
      title="Ton numéro"
      step={1}
      heading={signing ? 'On commence par ton numéro.' : 'Content de te revoir.'}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/vendeur'))}
      error={error}
      action={{ label: busy ? 'Un instant…' : signing ? 'Créer mon compte' : 'Se connecter', disabled: busy, onPress: () => { void send(); } }}>
      <Text style={vendorText.body}>{signing ? 'Avec un mot de passe. C’est le même compte que pour donner des avis.' : 'Entre ton numéro et ton mot de passe.'}</Text>
      <CredentialFields {...fields} />
      <Pressable accessibilityRole="button" accessibilityLabel={signing ? 'J’ai déjà un compte' : 'Créer un compte'} disabled={busy} onPress={switchMode} style={styles.switch}>
        <Text style={vendorText.link}>{signing ? 'J’ai déjà un compte' : 'Créer un compte'}</Text>
      </Pressable>
      <Note icon="shield">Ce numéro ne s’affiche pas sur ta fiche. À l’étape suivante, tu pourras en donner un pour les clients.</Note>
      {!auth().online && <Text style={styles.test}>Mode test : le compte reste sur ce téléphone, le mot de passe n’est pas vérifié.</Text>}
    </VendorStep>
  );
}

const styles = StyleSheet.create({
  switch: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  test: { fontFamily: fonts.textBold, fontSize: 13, color: colors.orangeFonce, textAlign: 'center' },
});
