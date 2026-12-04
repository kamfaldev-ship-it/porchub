import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { distanceMeters, openStatus } from '@/data/logic';
import { Spot } from '@/data/spots';
import { SpotSheet } from '@/map/SpotSheet';
import { useMe } from '@/state/me';
import { useOrigin } from '@/state/search';
import { useSpots } from '@/state/spots';
import { useNow } from '@/state/useNow';
import { Btn } from '@/ui/Btn';
import { Icon } from '@/ui/Icon';
import { Mascot } from '@/ui/Mascot';
import { SpotItem } from '@/ui/SpotItem';
import { Toast, useToast } from '@/ui/Toast';
import { colors, fonts } from '@/ui/theme';
import { useOffline } from './useOffline';

/** Recouvre l'application quand le réseau manque, sans perdre l'écran en cours. */
export function OfflineGate() {
  const { offline, check } = useOffline();
  return offline ? (
    <View testID="recouvrement" style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <OfflineScreen retry={check} />
    </View>
  ) : null;
}

/** 22 · Hors connexion */
export function OfflineScreen({ retry }: { retry: () => Promise<boolean> | boolean }) {
  const insets = useSafeAreaInsets();
  const { me } = useMe();
  const { spots } = useSpots();
  const origin = useOrigin();
  const now = useNow();
  const toast = useToast();
  const [selected, setSelected] = useState<Spot | null>(null);
  const seen = me.seen.map((id) => spots.find((s) => s.id === id)).filter((s): s is Spot => !!s);

  return (
    <View style={styles.root}>
      <View style={[styles.banner, { paddingTop: insets.top + 12 }]}>
        <Icon name="wifioff" size={18} color={colors.creme} />
        <Text style={styles.bannerText}>Pas de réseau</Text>
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.center}>
          <Mascot mood="endormi" size={150} live />
          <Text accessibilityRole="header" style={styles.title}>Tu es hors connexion.</Text>
          <Text style={styles.text}>On garde les derniers spots que tu as vus. Reviens quand le réseau repasse.</Text>
        </View>
        <Text style={styles.section}>Derniers spots vus</Text>
        {seen.map((s) => (
          <SpotItem key={s.id} spot={s} open={openStatus(s, now).open} distance={distanceMeters(origin, s)} onPress={() => setSelected(s)} />
        ))}
        {seen.length === 0 && <Text style={styles.text}>Aucun spot consulté pour le moment.</Text>}
      </ScrollView>
      <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.footer}>
        <Toast message={toast.message} />
        <Btn label="Réessayer" icon="refresh" block onPress={async () => { if (await retry()) toast.show('Toujours pas de réseau.'); }} />
      </SafeAreaView>
      <SpotSheet spot={selected} origin={origin} now={now} onClose={() => setSelected(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.creme },
  banner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: colors.brun, paddingBottom: 12, paddingHorizontal: 16 },
  bannerText: { fontFamily: fonts.textBold, fontSize: 14, color: colors.creme },
  body: { paddingHorizontal: 16, paddingBottom: 12, gap: 12 },
  center: { alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 24 },
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32, color: colors.brun, textAlign: 'center' },
  text: { fontFamily: fonts.text, fontSize: 16, lineHeight: 24, color: colors.brunDoux, textAlign: 'center' },
  section: { fontFamily: fonts.display, fontSize: 18, color: colors.brun, marginHorizontal: 4, marginTop: 8 },
  footer: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16, gap: 8 },
});
