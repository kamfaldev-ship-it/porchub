/** Cadre commun aux écrans de l'inscription vendeur : titre, progression, contenu défilant, bouton fixe. */
import { Redirect } from 'expo-router';
import { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, TextInputProps, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SpotDraft } from '@/data/vendor';
import { useMe } from '@/state/me';
import { useVendor } from '@/state/vendor';
import { Btn } from './Btn';
import { Icon, IconName } from './Icon';
import { BackButton } from './Onboarding';
import { TextField } from './TextField';
import { colors, fonts } from './theme';

export const TOTAL_STEPS = 8;

type Props = {
  title: string;
  /** Sans numéro : pas de barre de progression (écran de connexion). */
  step?: number;
  heading?: string;
  onBack: () => void;
  action: { label: string; onPress: () => void; disabled?: boolean };
  error?: string | null;
  children: ReactNode;
  /** Écran sans défilement (carte). */
  fixed?: boolean;
};

export function VendorStep({ title, step, heading, onBack, action, error, children, fixed }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.root}>
      <KeyboardAvoidingView behavior="padding" style={styles.frame}>
        <View style={styles.header}>
          <BackButton onPress={onBack} />
          <Text style={styles.title}>{title}</Text>
        </View>
        {step !== undefined && (
          <View accessible accessibilityLabel={`Étape ${step} sur ${TOTAL_STEPS}`} style={styles.progress}>
            <View style={styles.bars}>
              {Array.from({ length: TOTAL_STEPS }, (_, i) => (
                <View key={i} style={[styles.bar, i < step && styles.barOn]} />
              ))}
            </View>
            <Text style={styles.count}>Étape {step} sur {TOTAL_STEPS}</Text>
          </View>
        )}
        {fixed ? (
          <View style={{ flex: 1 }}>{children}</View>
        ) : (
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
            {heading && <Text accessibilityRole="header" style={styles.heading}>{heading}</Text>}
            {children}
          </ScrollView>
        )}
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          <Btn label={action.label} block disabled={action.disabled} onPress={action.onPress} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Les écrans de saisie demandent un compte et le brouillon relu. */
export function VendorGate({ children }: { children: (draft: SpotDraft) => ReactNode }) {
  const { me, ready } = useMe();
  const vendor = useVendor();
  if (!ready || !vendor.ready) return <View style={styles.root} />;
  if (!me.session) return <Redirect href="/vendeur/compte" />;
  return <>{children(vendor.draft)}</>;
}

export function Field({ label, hint, ...props }: TextInputProps & { label: string; hint?: string }) {
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <TextField accessibilityLabel={label} {...props} />
      {hint && <Text style={styles.hint}>{hint}</Text>}
    </View>
  );
}

export function Note({ icon, children }: { icon: IconName; children: string }) {
  return (
    <View style={styles.note}>
      <Icon name={icon} color={colors.orangeFonce} />
      <Text style={styles.noteText}>{children}</Text>
    </View>
  );
}

export const vendorText = StyleSheet.create({
  body: { fontFamily: fonts.text, fontSize: 16, lineHeight: 24, color: colors.brunDoux },
  label: { fontFamily: fonts.textBold, fontSize: 14, color: colors.brun, marginBottom: 8 },
  sub: { fontFamily: fonts.display, fontSize: 18, color: colors.brun, marginTop: 6 },
  link: { fontFamily: fonts.textBold, fontSize: 15, color: colors.orangeFonce },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.creme },
  frame: { flex: 1, width: '100%', maxWidth: 430, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  title: { flex: 1, fontFamily: fonts.display, fontSize: 24, color: colors.brun },
  progress: { paddingHorizontal: 20, paddingBottom: 6 },
  bars: { flexDirection: 'row', gap: 6 },
  bar: { flex: 1, height: 6, borderRadius: 99, backgroundColor: colors.sable },
  barOn: { backgroundColor: colors.orange },
  count: { fontFamily: fonts.textBold, fontSize: 13, color: colors.taupe, marginTop: 8 },
  body: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24, gap: 16 },
  heading: { fontFamily: fonts.display, fontSize: 30, lineHeight: 34, color: colors.brun },
  footer: { paddingTop: 12, paddingHorizontal: 20, gap: 8, borderTopWidth: 1, borderTopColor: '#EFE5D3', backgroundColor: colors.creme, boxShadow: '0px -6px 20px rgba(58,26,20,0.1)' },
  error: { fontFamily: fonts.textBold, fontSize: 14, lineHeight: 20, color: colors.rougeFonce, textAlign: 'center' },
  label: { fontFamily: fonts.textBold, fontSize: 14, color: colors.brun, marginBottom: 8 },
  hint: { fontFamily: fonts.textSemi, fontSize: 14, lineHeight: 20, color: colors.taupe, marginTop: 6 },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, backgroundColor: '#FFE9DC', borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16 },
  noteText: { flex: 1, fontFamily: fonts.textSemi, fontSize: 14, lineHeight: 20, color: colors.brun },
});
