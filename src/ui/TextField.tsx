import { useState } from 'react';
import { Platform, StyleSheet, TextInput, TextInputProps } from 'react-native';
import { colors, fonts } from './theme';

/** Champ de saisie : bordure orange quand on écrit. */
export function TextField({ style, onFocus, onBlur, ...props }: TextInputProps) {
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      {...props}
      placeholderTextColor={colors.taupe}
      onFocus={(e) => { setFocused(true); onFocus?.(e); }}
      onBlur={(e) => { setFocused(false); onBlur?.(e); }}
      style={[styles.field, focused && styles.focused, style]}
    />
  );
}

const styles = StyleSheet.create({
  field: { minHeight: 56, borderRadius: 18, borderWidth: 2, borderColor: colors.sable, backgroundColor: colors.blanc, paddingHorizontal: 16, fontFamily: fonts.textSemi, fontSize: 17, color: colors.brun, ...Platform.select({ web: { outlineStyle: 'none' } as object, default: {} }) },
  focused: { borderColor: colors.orange, boxShadow: '0px 0px 0px 4px rgba(249,106,27,0.18)' },
});
