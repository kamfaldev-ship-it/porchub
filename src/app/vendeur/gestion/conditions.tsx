import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Btn } from '@/ui/Btn';
import { Icon, IconName } from '@/ui/Icon';
import { colors, fonts } from '@/ui/theme';
import { cardShadow, VendorPage, vendorBack } from '@/ui/VendorPage';

const SECTIONS: { icon: IconName; title: string; body: string }[] = [
  { icon: 'lock', title: 'Tes données', body: 'On garde ton numéro de connexion, les informations de ton spot et des compteurs anonymes (vues, appels, itinéraires, favoris). On ne vend pas ton numéro.' },
  { icon: 'video', title: 'Ce que tu publies', body: 'Tes vidéos et tes prix restent à toi. Ils doivent être vrais et filmés chez toi. Chaque vidéo est vérifiée avant publication. Les faux avis, insultes et contenus choquants sont interdits. Le numéro « pour les clients » est visible par tout le monde.' },
  { icon: 'wallet', title: 'Prix', body: 'Cette version est gratuite : aucun paiement n’est demandé.' },
  { icon: 'msg', title: 'Les avis', body: 'Les avis viennent des clients. Tu peux répondre et signaler un faux avis.' },
];

/** Vendeur 36 · Conditions et confidentialité en résumé */
export default function ConditionsVendeur() {
  return (
    <VendorPage title="Conditions" subtitle="Le résumé simple" onBack={() => vendorBack('/vendeur/gestion/compte')}>
      {SECTIONS.map((s) => (
        <View key={s.title} style={styles.card}>
          <View style={styles.icon}>
            <Icon name={s.icon} size={20} color={colors.orangeFonce} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{s.title}</Text>
            <Text style={styles.body}>{s.body}</Text>
          </View>
        </View>
      ))}
      <Btn label="Conditions d’utilisation" icon="list" kind="outline" block onPress={() => router.push('/conditions')} />
      <Btn label="Politique de confidentialité" icon="lock" kind="outline" block onPress={() => router.push('/confidentialite')} />
    </VendorPage>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', gap: 12, backgroundColor: colors.blanc, borderRadius: 24, padding: 16, boxShadow: cardShadow },
  icon: { width: 42, height: 42, borderRadius: 99, backgroundColor: colors.peche, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.display, fontSize: 17, color: colors.brun },
  body: { fontFamily: fonts.textSemi, fontSize: 14, lineHeight: 20, color: colors.brunDoux, marginTop: 2 },
});
