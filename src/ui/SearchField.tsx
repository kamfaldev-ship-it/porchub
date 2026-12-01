import { useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Icon } from './Icon';
import { BackButton } from './Onboarding';
import { colors, fonts } from './theme';

type Props = { value: string; onChange: (t: string) => void; onSubmit: () => void; onBack: () => void; onClear?: () => void; autoFocus?: boolean; highlighted?: boolean };

export function SearchField({ value, onChange, onSubmit, onBack, onClear, autoFocus, highlighted }: Props) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.row}>
      <BackButton onPress={onBack} />
      <View style={[styles.field, (highlighted || focused) && styles.highlighted]}>
        <Icon name="search" size={20} color={colors.taupe} />
        <TextInput
          accessibilityLabel="Recherche"
          value={value}
          onChangeText={onChange}
          onSubmitEditing={onSubmit}
          autoFocus={autoFocus}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoCorrect={false}
          returnKeyType="search"
          placeholder="Un spot, un plat, une commune"
          placeholderTextColor={colors.taupe}
          maxLength={60}
          style={styles.input}
        />
        {onClear && (
          <Pressable accessibilityRole="button" accessibilityLabel="Effacer la recherche" onPress={onClear} style={styles.clear}>
            <Icon name="x" size={18} color={colors.taupe} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  field: { flex: 1, height: 52, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.blanc, borderWidth: 2, borderColor: colors.sable, borderRadius: 999, paddingLeft: 16, paddingRight: 6 },
  highlighted: { borderColor: colors.orange, boxShadow: '0px 0px 0px 4px rgba(249,106,27,0.18)' },
  input: { flex: 1, minWidth: 0, height: 44, fontFamily: fonts.textSemi, fontSize: 15, color: colors.brun, ...Platform.select({ web: { outlineStyle: 'none' } as object, default: {} }) },
  clear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
