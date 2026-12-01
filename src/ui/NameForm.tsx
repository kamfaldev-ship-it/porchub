import { useRef, useState } from 'react';
import { Text, StyleSheet } from 'react-native';
import { Btn } from './Btn';
import { TextField } from './TextField';
import { colors, fonts } from './theme';

type Props = {
  label: string;
  submit: string;
  maxLength: number;
  initial?: string;
  /** Message à afficher si la valeur est refusée, sinon `null`. */
  check: (value: string) => string | null;
  /** Peut renvoyer un message d'échec (enregistrement en ligne). */
  onSubmit: (value: string) => void | Promise<string | null>;
};

/** Saisie d'un nom court (liste de favoris, prénom). */
export function NameForm({ label, submit, maxLength, initial = '', check, onSubmit }: Props) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const sending = useRef(false);
  const send = async () => {
    if (sending.current) return;
    const problem = check(value);
    if (problem) return setError(problem);
    sending.current = true;
    const failure = await onSubmit(value.trim());
    sending.current = false;
    if (failure) setError(failure);
  };
  return (
    <>
      <TextField
        accessibilityLabel={label}
        placeholder={label}
        value={value}
        maxLength={maxLength}
        autoFocus
        returnKeyType="done"
        onSubmitEditing={send}
        onChangeText={(t) => { setValue(t); setError(null); }}
      />
      {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <Btn label={submit} block onPress={send} />
    </>
  );
}

const styles = StyleSheet.create({
  error: { fontFamily: fonts.textBold, fontSize: 14, color: colors.rougeFonce },
});
