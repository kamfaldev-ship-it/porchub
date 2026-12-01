/** Cadre des écrans de gestion (vendeur 13 à 36) : titre, contenu, bouton fixe ou barre d'onglets. */
import { Href, Redirect, router, useFocusEffect } from 'expo-router';
import { ReactNode, useCallback, useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Result } from '@/auth/backend';
import { server } from '@/data/server';
import type { VendorSpace } from '@/data/space';
import { back } from '@/nav';
import { useMe } from '@/state/me';
import { useSpaceState } from '@/state/space';
import { Btn } from './Btn';
import { Icon, IconName } from './Icon';
import { Mascot, Mood } from './Mascot';
import { BackButton } from './Onboarding';
import { colors, fonts } from './theme';

const TABS = [
  { label: 'Stats', icon: 'chart', path: '/vendeur/gestion' },
  { label: 'Ma fiche', icon: 'home', path: '/vendeur/gestion/fiche' },
  { label: 'Avis', icon: 'msg', path: '/vendeur/gestion/avis' },
  { label: 'Compte', icon: 'user', path: '/vendeur/gestion/compte' },
] as const;
export type VendorTab = (typeof TABS)[number]['label'];

/** Retour à l'écran précédent, ou à l'écran donné si on est arrivé directement ici. */
export const vendorBack = (fallback: Href) => (router.canGoBack() ? router.back() : router.replace(fallback));

type Props = {
  title: string;
  subtitle?: string;
  /** Présent : bouton retour. */
  onBack?: () => void;
  right?: ReactNode;
  footer?: ReactNode;
  tab?: VendorTab;
  children: ReactNode;
};

export function VendorPage({ title, subtitle, onBack, right, footer, tab, children }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.root}>
      <KeyboardAvoidingView behavior="padding" style={styles.frame}>
        <View style={styles.header}>
          {onBack && <BackButton onPress={onBack} />}
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={[styles.title, !onBack && styles.big]}>{title}</Text>
            {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
          </View>
          {right}
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.body, !footer && !tab && { paddingBottom: insets.bottom + 24 }]}>
          {children}
        </ScrollView>
        {footer && <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>{footer}</View>}
        {tab && <VendorTabbar active={tab} />}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function VendorTabbar({ active }: { active: VendorTab }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.tabs, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {TABS.map((t) => {
        const on = t.label === active;
        const color = on ? colors.orangeFonce : colors.taupe;
        return (
          <Pressable key={t.label} accessibilityRole="tab" accessibilityLabel={`Onglet ${t.label}`} accessibilityState={{ selected: on }} aria-selected={on} onPress={() => { if (!on) router.replace(t.path); }} style={styles.tab}>
            <Icon name={t.icon} size={24} color={color} />
            <Text style={{ fontFamily: fonts.textBold, fontSize: 12, color }}>{t.label}</Text>
            <View style={{ width: 5, height: 5, borderRadius: 99, backgroundColor: on ? colors.orange : 'transparent' }} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** Les écrans de gestion demandent un compte et un spot en ligne. */
export function SpaceGate({ children }: { children: (space: VendorSpace) => ReactNode }) {
  const { me, ready } = useMe();
  const { space, loading, reload } = useSpaceState();
  // Relu à chaque retour sur un écran : les nouveaux avis et les décisions de modération apparaissent.
  useFocusEffect(useCallback(() => { void reload(); }, [reload]));
  if (!ready) return <View style={styles.root} />;
  if (!me.session) return <Redirect href={{ pathname: '/vendeur/compte', params: { mode: 'connexion' } }} />;
  if (space?.spot.published) return <>{children(space)}</>;
  // Pas de spot, ou pas encore en ligne : la page de suivi l'explique.
  if (!loading && (space !== undefined || !server().online)) return <Redirect href="/vendeur/mon-spot" />;
  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.waiting}>
        <Mascot mood={loading ? 'content' : 'triste'} size={110} />
        <Text accessibilityRole="header" style={styles.title}>{loading ? 'Un instant…' : 'Impossible de charger'}</Text>
        {!loading && (
          <>
            <Text style={styles.waitingText}>Vérifie ta connexion. Si le problème reste, cette partie n’est peut-être pas encore activée sur le serveur.</Text>
            <Btn label="Réessayer" onPress={() => { void reload(); }} />
            <Btn label="Retour" kind="ghost" onPress={() => back('/profil')} />
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

/** Un envoi à la fois ; le message d'erreur reste à l'écran jusqu'au prochain essai. */
export function useSend() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sending = useRef(false);
  const { save } = useSpaceState();
  const send = async (work: () => Promise<Result>, done?: () => void) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    const result = await save(work);
    sending.current = false;
    setBusy(false);
    if (result.ok) done?.();
    else setError(result.message);
  };
  return { busy, error, setError, send };
}

export function Rows({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

type RowProps = { icon: IconName; label: string; value?: string; onPress: () => void; first?: boolean; danger?: boolean };

export function Row({ icon, label, value, onPress, first, danger }: RowProps) {
  const color = danger ? colors.rougeFonce : colors.brun;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={value ? `${label} : ${value}` : label} onPress={onPress} style={[styles.row, !first && styles.line]}>
      <Icon name={icon} size={20} color={danger ? colors.rougeFonce : colors.taupe} />
      <Text style={[styles.rowLabel, { color }]}>{label}</Text>
      {value !== undefined && <Text numberOfLines={1} style={styles.rowValue}>{value}</Text>}
      {!danger && <Icon name="chev-r" size={18} color={colors.taupe} />}
    </Pressable>
  );
}

export function Empty({ mood, title, text }: { mood: Mood; title: string; text: string }) {
  return (
    <View style={styles.empty}>
      <Mascot mood={mood} size={96} />
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.waitingText}>{text}</Text>
    </View>
  );
}

export const cardShadow = '0px 4px 14px rgba(58,26,20,0.08)';

export const pageText = StyleSheet.create({
  help: { fontFamily: fonts.textSemi, fontSize: 14, lineHeight: 20, color: colors.taupe },
  body: { fontFamily: fonts.textSemi, fontSize: 16, lineHeight: 23, color: colors.brunDoux },
  error: { fontFamily: fonts.textBold, fontSize: 14, lineHeight: 20, color: colors.rougeFonce, textAlign: 'center' },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.creme },
  frame: { flex: 1, width: '100%', maxWidth: 430, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  title: { fontFamily: fonts.display, fontSize: 24, color: colors.brun },
  big: { fontSize: 28, paddingLeft: 4 },
  subtitle: { fontFamily: fonts.textSemi, fontSize: 13, color: colors.taupe },
  body: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24, gap: 14 },
  footer: { paddingTop: 12, paddingHorizontal: 20, gap: 8, borderTopWidth: 1, borderTopColor: '#EFE5D3', backgroundColor: colors.creme, boxShadow: '0px -6px 20px rgba(58,26,20,0.1)' },
  tabs: { flexDirection: 'row', justifyContent: 'space-around', backgroundColor: colors.blanc, paddingTop: 8, paddingHorizontal: 8, borderTopLeftRadius: 24, borderTopRightRadius: 24, boxShadow: '0px -6px 20px rgba(58,26,20,0.08)' },
  tab: { minWidth: 68, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 2 },
  waiting: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  waitingText: { fontFamily: fonts.textSemi, fontSize: 15, lineHeight: 22, color: colors.brunDoux, textAlign: 'center' },
  card: { backgroundColor: colors.blanc, borderRadius: 24, paddingHorizontal: 16, paddingVertical: 4, boxShadow: cardShadow },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8 },
  line: { borderTopWidth: 1, borderTopColor: '#F4EDE0' },
  rowLabel: { flex: 1, fontFamily: fonts.textBold, fontSize: 15 },
  rowValue: { maxWidth: '45%', fontFamily: fonts.textSemi, fontSize: 13, color: colors.taupe },
  empty: { alignItems: 'center', gap: 6, paddingVertical: 24 },
  emptyTitle: { fontFamily: fonts.display, fontSize: 22, color: colors.brun, textAlign: 'center' },
});
