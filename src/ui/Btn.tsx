import { Pressable, StyleSheet, Text, ViewStyle } from 'react-native';
import { Icon, IconName } from './Icon';
import { colors, fonts } from './theme';

const KINDS = {
  primary: { bg: colors.orange, fg: colors.brun, border: colors.orange },
  dark: { bg: colors.brun, fg: colors.creme, border: colors.brun },
  outline: { bg: 'transparent', fg: colors.brun, border: colors.brun },
  ghost: { bg: 'transparent', fg: colors.orangeFonce, border: 'transparent' },
  wa: { bg: colors.vertWa, fg: colors.blanc, border: colors.vertWa },
  danger: { bg: 'transparent', fg: colors.rougeFonce, border: colors.rouge },
} as const;

type Props = {
  label: string;
  onPress: () => void;
  kind?: keyof typeof KINDS;
  size?: 'md' | 'sm';
  icon?: IconName;
  block?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
};

export function Btn({ label, onPress, kind = 'primary', size = 'md', icon, block, disabled, style }: Props) {
  const k = KINDS[kind];
  const sm = size === 'sm';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: k.bg, borderColor: k.border, minHeight: sm ? 44 : 52, paddingHorizontal: sm ? 18 : 26 },
        block && styles.block,
        kind === 'primary' && styles.shadow,
        (pressed || disabled) && { opacity: disabled ? 0.45 : 0.8 },
        style,
      ]}>
      {icon && <Icon name={icon} size={20} color={k.fg} />}
      <Text style={{ fontFamily: fonts.display, fontSize: sm ? 15 : 17, color: k.fg }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, borderWidth: 2, borderRadius: 999, alignSelf: 'center' },
  block: { alignSelf: 'stretch' },
  shadow: { boxShadow: '0px 6px 16px rgba(249,106,27,0.35)' },
});
