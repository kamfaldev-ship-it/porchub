import { router, useLocalSearchParams } from 'expo-router';
import { ReactNode, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { menuOf, menuSections, weekHours } from '@/data/details';
import { server } from '@/data/server';
import { formatPrice } from '@/data/logic';
import { fullPhone } from '@/data/me';
import { Spot } from '@/data/spots';
import { useSpot } from '@/state/spots';
import { useNow } from '@/state/useNow';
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

/** 08 · Horaires, menu, infos, signalement */
function Infos({ spot }: { spot: Spot }) {
  const insets = useSafeAreaInsets();
  const now = useNow();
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
        <Panel title="Horaires">
          {weekHours(spot, now).map((d) => (
            <View key={d.day} accessible style={[styles.row, d.today && styles.today]}>
              <Text style={[styles.cell, d.today && styles.todayText]}>{d.day}{d.today ? " · aujourd'hui" : ''}</Text>
              <Text style={[styles.cell, d.closed && { color: colors.rougeFonce }, d.today && !d.closed && styles.todayText]}>{d.label}</Text>
            </View>
          ))}
        </Panel>
        <Panel title="Menu et prix">
          {menuOf(spot).length === 0 && <Text style={styles.info}>Pas encore de menu. Prix : de {formatPrice(spot.priceMin)} à {formatPrice(spot.priceMax)} F.</Text>}
          {menuSections(menuOf(spot)).map((section, n, all) => (
            <View key={section.kind}>
              {all.length > 1 && <Text accessibilityRole="header" style={[styles.kind, n > 0 && { marginTop: 12 }]}>{section.title}</Text>}
              {section.items.map((item, i) => (
                <View key={`${i}-${item.name}`} accessible style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cell}>{item.name}</Text>
                    {!!item.note && <Text style={styles.note}>{item.note}</Text>}
                  </View>
                  <Text style={styles.price}>{formatPrice(item.price)} F</Text>
                </View>
              ))}
            </View>
          ))}
        </Panel>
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
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: '#F4EDE0' },
  today: { backgroundColor: '#E3F4E8', borderRadius: 12, paddingHorizontal: 10, marginHorizontal: -10 },
  todayText: { color: '#1F6E3F', fontFamily: fonts.textBold },
  cell: { fontFamily: fonts.textSemi, fontSize: 15, color: colors.brun },
  price: { fontFamily: fonts.display, fontSize: 15, color: colors.brun },
  kind: { fontFamily: fonts.textBold, fontSize: 13, letterSpacing: 1, textTransform: 'uppercase', color: colors.orangeFonce, paddingBottom: 2 },
  note: { fontFamily: fonts.textSemi, fontSize: 13, color: colors.taupe },
  info: { fontFamily: fonts.textSemi, fontSize: 15, lineHeight: 24, color: colors.brunDoux },
  footer: { paddingTop: 12, paddingHorizontal: 16, gap: 8, borderTopWidth: 1, borderTopColor: '#EFE5D3', backgroundColor: colors.creme, boxShadow: '0px -6px 20px rgba(58,26,20,0.1)' },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flex: 1, paddingHorizontal: 4 },
});
