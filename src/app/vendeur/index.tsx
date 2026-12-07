import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';
import { back } from '@/nav';
import { useMe } from '@/state/me';
import { useMySpot } from '@/state/useMySpot';
import { Btn } from '@/ui/Btn';
import { Icon, IconName } from '@/ui/Icon';
import { Mascot } from '@/ui/Mascot';
import { SpotMarker } from '@/ui/Marker';
import { colors, fonts } from '@/ui/theme';

/** Vendeur 01 · Présentation. Première version gratuite : ni tarif ni paiement. */
export default function AccueilVendeur() {
  const insets = useSafeAreaInsets();
  const { me } = useMe();
  const { spot } = useMySpot();
  const start = () => router.push(spot ? '/vendeur/mon-spot' : '/vendeur/compte'); // le compte vérifie le code à 4 chiffres
  const login = () => router.push(me.session ? '/vendeur/mon-spot' : { pathname: '/vendeur/compte', params: { mode: 'connexion' } });

  return (
    <View style={styles.root}>
      <ScrollView bounces={false} contentContainerStyle={{ paddingBottom: 8 }}>
        <View style={[styles.hero, { paddingTop: insets.top + 12 }]}>
          <View style={styles.top}>
            <Pressable accessibilityRole="button" accessibilityLabel="Retour" onPress={() => back('/profil')} style={styles.back}>
              <Icon name="chev-l" color={colors.creme} />
            </Pressable>
            <View style={styles.brand}>
              <Text style={styles.logo}>Porc<Text style={{ color: colors.orangeClair }}>Hub</Text></Text>
              <View style={styles.pill}><Text style={styles.pillText}>Vendeurs</Text></View>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="J’ai un compte" onPress={login} style={styles.account}>
              <Text style={styles.accountText}>Connexion</Text>
            </Pressable>
          </View>
          <View style={styles.halo}>
            <Mascot mood="fourchette" size={150} live />
          </View>
          <Text accessibilityRole="header" style={styles.title}>Fais venir les gourmands chez toi.</Text>
          <Text style={styles.lead}>Ton spot sur la carte de PorcHub, avec tes prix et tes horaires. Pas de carte bancaire.</Text>
        </View>

        <View style={styles.content}>
          <Text style={styles.heading}>Ce que voient les clients</Text>
          <View style={styles.preview}>
            <View style={styles.map} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Svg width="100%" height="100%" viewBox="0 0 330 120" preserveAspectRatio="xMidYMid slice">
                <Rect width="330" height="120" fill="#F3EAD8" />
                <Path d="M0 78C60 60 100 96 170 82S280 60 330 74v20C270 84 230 108 160 104S50 90 0 102Z" fill="#CFE6EE" />
                <Path d="M-5 34C80 44 150 18 335 40M90-5c-8 50 14 80 4 130M240-5c-10 40 12 90 0 130" stroke="#fff" strokeWidth="5" fill="none" />
              </Svg>
              <View style={styles.marker}><SpotMarker type="grill" size={54} /></View>
            </View>
            <View>
              <Text style={styles.spotName}>Chez Tantie Awa</Text>
              <Text style={styles.spotNote}>Exemple : ton marqueur sur la carte</Text>
            </View>
          </View>

          <View style={{ gap: 10 }}>
            <Point icon="phone" text="Appel, WhatsApp et itinéraire en un geste" />
            <Point icon="video" text="Tes vidéos sur ta fiche" />
            <Point icon="chart" text="Le nombre de personnes qui te trouvent" />
          </View>

          <View style={styles.free}>
            <Text style={styles.kicker}>Inscription</Text>
            <Text style={styles.price}>Gratuit</Text>
            <Text style={styles.freeText}>On vérifie chaque spot avant de le mettre sur la carte.</Text>
          </View>
        </View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <Btn label={spot ? 'Voir mon spot' : 'Inscrire mon spot'} block onPress={start} />
        {!me.session && <Btn label="J’ai déjà un compte vendeur" kind="outline" block onPress={login} style={{ marginTop: 10 }} />}
      </View>
    </View>
  );
}

const Point = ({ icon, text }: { icon: IconName; text: string }) => (
  <View style={styles.point}>
    <View style={styles.pointIcon}><Icon name={icon} color={colors.orangeFonce} /></View>
    <Text style={styles.pointText}>{text}</Text>
  </View>
);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.creme, width: '100%', maxWidth: 430, alignSelf: 'center' },
  hero: { backgroundColor: colors.brun, paddingHorizontal: 24, paddingBottom: 30, borderBottomLeftRadius: 36, borderBottomRightRadius: 36 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  back: { width: 44, height: 44, marginLeft: -10, alignItems: 'center', justifyContent: 'center' },
  brand: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  logo: { fontFamily: fonts.display, fontSize: 24, color: colors.creme },
  pill: { backgroundColor: colors.orange, borderRadius: 99, paddingVertical: 3, paddingHorizontal: 10 },
  pillText: { fontFamily: fonts.textBold, fontSize: 12, color: colors.brun },
  account: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 99, borderWidth: 1.5, borderColor: 'rgba(255,248,236,0.5)' },
  accountText: { fontFamily: fonts.textBold, fontSize: 15, color: colors.creme },
  halo: { alignSelf: 'center', width: 190, height: 190, borderRadius: 99, backgroundColor: colors.orange, alignItems: 'center', justifyContent: 'center', marginTop: 8, marginBottom: 20 },
  title: { fontFamily: fonts.display, fontSize: 38, lineHeight: 41, color: colors.creme, marginBottom: 12 },
  lead: { fontFamily: fonts.text, fontSize: 17, lineHeight: 25, color: colors.sable },
  content: { paddingHorizontal: 20, paddingVertical: 24, gap: 18 },
  heading: { fontFamily: fonts.display, fontSize: 22, color: colors.brun },
  preview: { backgroundColor: colors.blanc, borderRadius: 24, padding: 14, gap: 12, boxShadow: '0px 4px 14px rgba(58,26,20,0.08)' },
  map: { height: 120, borderRadius: 14, overflow: 'hidden' },
  marker: { position: 'absolute', alignSelf: 'center', top: 30 },
  spotName: { fontFamily: fonts.display, fontSize: 18, color: colors.brun },
  spotNote: { fontFamily: fonts.textSemi, fontSize: 13, color: colors.taupe },
  point: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pointIcon: { width: 44, height: 44, borderRadius: 99, backgroundColor: colors.peche, alignItems: 'center', justifyContent: 'center' },
  pointText: { flex: 1, fontFamily: fonts.textSemi, fontSize: 16, lineHeight: 22, color: colors.brun },
  free: { backgroundColor: colors.brun, borderRadius: 28, padding: 22, alignItems: 'center' },
  kicker: { fontFamily: fonts.textBold, fontSize: 13, letterSpacing: 1.3, textTransform: 'uppercase', color: colors.orangeClair },
  price: { fontFamily: fonts.display, fontSize: 48, color: colors.creme },
  freeText: { fontFamily: fonts.textSemi, fontSize: 15, lineHeight: 22, color: colors.sable, textAlign: 'center' },
  footer: { paddingTop: 12, paddingHorizontal: 20, borderTopWidth: 1, borderTopColor: '#EFE5D3', backgroundColor: colors.creme, boxShadow: '0px -6px 20px rgba(58,26,20,0.1)' },
});
