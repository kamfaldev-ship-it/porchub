import { router, useLocalSearchParams } from 'expo-router';
import { ReactNode, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { server } from '@/data/server';
import { fullPhone } from '@/data/me';
import { Spot } from '@/data/spots';
import { useSpot } from '@/state/spots';
import { Btn } from '@/ui/Btn';
import { BackButton } from '@/ui/Onboarding';
import { ReportSheet } from '@/ui/ReportSheet';
import { SpotNotFound } from '@/ui/SpotNotFound';
import { Toast } from '@/ui/Toast';
import { useContact } from '@/ui/useContact';
import { colors, fonts } from '@/ui/theme';

export default function InfosSpot() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const spot = useSpot(id);
  return spot ? <Infos spot={spot} /> : <SpotNotFound />;
}

/** 08 · Contact, adresse, signalement (le menu et les horaires sont sur la fiche) */
function Infos({ spot }: { spot: Spot }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [reporting, setReporting] = useState(false);
  const { toast, call, whatsapp, directions } = useContact(spot);
  // Sur les petits téléphones, les trois boutons passent sans icône.
  const narrow = width < 360;
  const goBack = () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/spot/[id]', params: { id: spot.id } }));

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.root}>
      <View style={styles.header}>
        <BackButton onPress={goBack} />
        <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>{spot.name}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        <Panel title="Infos">
          <Text style={styles.info}>{spot.address}</Text>
          <Text style={styles.info}>{spot.phone ? fullPhone(spot.phone) : spot.isTest === false ? 'Pas de numéro' : '[TÉLÉPHONE]'}</Text>
        </Panel>
        <Btn label="Signaler un problème" icon="flag" kind="danger" block onPress={() => setReporting(true)} />
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}>
        <Toast message={toast.message} />
        <View style={styles.actions}>
          <Btn label="Appeler" icon={narrow ? undefined : 'phone'} size="sm" style={styles.action} onPress={call} />
          <Btn label="WhatsApp" icon={narrow ? undefined : 'msg'} kind="wa" size="sm" style={styles.action} onPress={whatsapp} />
          <Btn label="Y aller" icon={narrow ? undefined : 'nav'} kind="dark" size="sm" style={styles.action} onPress={directions} />
        </View>
      </View>
      {reporting && <ReportSheet question={`${spot.name} : qu’est-ce qui ne va pas ?`} onSend={(reason) => server().report(spot.id, reason)} onClose={() => setReporting(false)} />}
    </SafeAreaView>
  );
}

const Panel = ({ title, children }: { title: string; children: ReactNode }) => (
  <View style={styles.panel}>
    <Text style={styles.panelTitle}>{title}</Text>
    {children}
  </View>
);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.creme },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  title: { flex: 1, fontFamily: fonts.display, fontSize: 22, color: colors.brun },
  body: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 24, gap: 16 },
  panel: { backgroundColor: colors.blanc, borderRadius: 24, padding: 18, boxShadow: '0px 4px 14px rgba(58,26,20,0.08)' },
  panelTitle: { fontFamily: fonts.display, fontSize: 20, color: colors.brun, marginBottom: 8 },
  info: { fontFamily: fonts.textSemi, fontSize: 15, lineHeight: 24, color: colors.brunDoux },
  footer: { paddingTop: 12, paddingHorizontal: 16, gap: 8, borderTopWidth: 1, borderTopColor: '#EFE5D3', backgroundColor: colors.creme, boxShadow: '0px -6px 20px rgba(58,26,20,0.1)' },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flex: 1, paddingHorizontal: 4 },
});
