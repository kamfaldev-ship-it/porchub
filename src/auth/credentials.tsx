/** Numéro et mot de passe : mêmes contrôles pour la connexion client et l'inscription vendeur. */
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatPhone, isValidPhone, phoneDigits, signIn } from '@/data/me';
import { useMe } from '@/state/me';
import { TextField } from '@/ui/TextField';
import { colors, fonts } from '@/ui/theme';
import { MAX_PASSWORD, MIN_PASSWORD } from './backend';
import { auth } from '.';

export type Mode = 'connexion' | 'inscription';

/** `onDone` n'est appelé que si la personne n'a pas quitté l'écran pendant l'attente. */
export function useCredentials(initial: Mode, onDone: (used: Mode) => void) {
  const { apply } = useMe();
  const [mode, setMode] = useState<Mode>(initial);
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false); // bloque le double toucher avant le nouveau rendu
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  const signing = mode === 'inscription';
  const edit = (set: (v: string) => void) => (v: string) => { set(v); setError(null); };
  const switchMode = () => {
    setMode(signing ? 'connexion' : 'inscription');
    setPassword('');
    setAgain('');
    setError(null);
  };

  const invalid = () => {
    if (!isValidPhone(phone)) return 'Entre un numéro à 10 chiffres qui commence par 0.';
    if (!password) return 'Entre ton mot de passe.';
    if (!signing) return null;
    if (password.length < MIN_PASSWORD) return `Choisis un mot de passe d’au moins ${MIN_PASSWORD} caractères.`;
    return password === again ? null : 'Les deux mots de passe sont différents.';
  };

  const send = async () => {
    if (sending.current) return;
    const problem = invalid();
    if (problem) return setError(problem);
    sending.current = true;
    setBusy(true);
    setError(null);
    const result = await (signing ? auth().signUp(phone, password) : auth().signIn(phone, password));
    sending.current = false;
    if (result.ok) apply((m) => signIn(m, phone));
    // La personne a pu quitter l'écran pendant l'attente : on ne la déplace pas.
    if (!alive.current) return;
    setBusy(false);
    if (!result.ok) return setError(result.message);
    onDone(mode);
  };

  return {
    signing, busy, error, switchMode, send,
    fields: { signing, phone, password, again, visible, setPhone: edit(setPhone), setPassword: edit(setPassword), setAgain: edit(setAgain), toggle: () => setVisible(!visible), submit: () => { void send(); } },
  };
}

export function CredentialFields({ signing, phone, password, again, visible, setPhone, setPassword, setAgain, toggle, submit }: ReturnType<typeof useCredentials>['fields']) {
  return (
    <View>
      <Text style={styles.label}>Ton numéro de téléphone</Text>
      <View style={styles.row}>
        <View style={styles.prefix}>
          <Text style={styles.prefixText}>+225</Text>
        </View>
        <TextField
          accessibilityLabel="Ton numéro de téléphone"
          placeholder="10 chiffres"
          keyboardType="number-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          value={formatPhone(phone)}
          maxLength={14}
          onChangeText={(t) => setPhone(phoneDigits(t))}
          style={{ flex: 1, minWidth: 0 }}
        />
      </View>

      <View style={styles.passwordHead}>
        <Text style={[styles.label, { marginBottom: 0 }]}>Mot de passe</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} onPress={toggle} style={styles.show}>
          <Text style={styles.linkSmall}>{visible ? 'Masquer' : 'Afficher'}</Text>
        </Pressable>
      </View>
      <TextField
        accessibilityLabel="Mot de passe"
        placeholder={signing ? `${MIN_PASSWORD} caractères au moins` : 'Ton mot de passe'}
        secureTextEntry={!visible}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={signing ? 'new-password' : 'current-password'}
        textContentType={signing ? 'newPassword' : 'password'}
        maxLength={MAX_PASSWORD}
        value={password}
        onChangeText={setPassword}
        onSubmitEditing={signing ? undefined : submit}
      />
      {signing && (
        <>
          <Text style={[styles.label, { marginTop: 14 }]}>Répète le mot de passe</Text>
          <TextField
            accessibilityLabel="Répète le mot de passe"
            placeholder="Le même mot de passe"
            secureTextEntry={!visible}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="new-password"
            textContentType="newPassword"
            maxLength={MAX_PASSWORD}
            value={again}
            onChangeText={setAgain}
            onSubmitEditing={submit}
          />
          <Text style={styles.warning}>Garde-le bien : pour l’instant, on ne peut pas le récupérer par SMS.</Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontFamily: fonts.textBold, fontSize: 14, color: colors.brun, marginBottom: 8 },
  row: { flexDirection: 'row', gap: 10 },
  prefix: { height: 56, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 18, borderWidth: 2, borderColor: colors.sable, backgroundColor: colors.blanc },
  prefixText: { fontFamily: fonts.textBold, fontSize: 17, color: colors.brun },
  passwordHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  show: { minHeight: 44, minWidth: 72, alignItems: 'flex-end', justifyContent: 'center' },
  linkSmall: { fontFamily: fonts.textBold, fontSize: 14, color: colors.orangeFonce },
  warning: { fontFamily: fonts.textSemi, fontSize: 14, lineHeight: 20, color: colors.brunDoux, marginTop: 8 },
});
