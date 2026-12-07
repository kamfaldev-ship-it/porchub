import { StyleSheet, Text, View } from 'react-native';
import { discountLabel, Offer, priceChange, timeLeft } from '@/data/offers';
import { Icon } from './Icon';
import { colors, fonts } from './theme';

/** Bandeau d'une offre du jour (fiche d'un spot). */
export function OfferBanner({ offer, now }: { offer: Offer; now: number }) {
  const left = timeLeft(offer.endsAt, now);
  if (!left) return null;
  return (
    <View accessible accessibilityLabel={`Offre du jour : ${offer.title}, ${discountLabel(offer)}. ${left}.`} style={styles.box}>
      <View style={styles.icon}><Icon name="zap" size={20} color={colors.brun} /></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.kicker}>OFFRE DU JOUR · {left.toUpperCase()}</Text>
        <Text style={styles.title}>{offer.title}</Text>
        <Text style={styles.amount}>{discountLabel(offer)}{priceChange(offer) ? `  ·  ${priceChange(offer)}` : ''}</Text>
        {!!offer.details && <Text style={styles.details}>{offer.details}</Text>}
      </View>
    </View>
  );
}

/** Petite étiquette d'une carte de spot. */
export function OfferTag({ label = 'Offre du jour' }: { label?: string }) {
  return (
    <View style={styles.tag}>
      <Icon name="zap" size={13} color={colors.brun} />
      <Text style={styles.tagText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: colors.peche, borderRadius: 20, borderWidth: 1.5, borderColor: colors.orange, padding: 14, marginBottom: 14 },
  icon: { width: 40, height: 40, borderRadius: 99, backgroundColor: colors.orange, alignItems: 'center', justifyContent: 'center' },
  kicker: { fontFamily: fonts.textBold, fontSize: 12, letterSpacing: 1, color: colors.orangeFonce },
  title: { fontFamily: fonts.display, fontSize: 18, lineHeight: 22, color: colors.brun, marginTop: 2 },
  amount: { fontFamily: fonts.display, fontSize: 20, lineHeight: 24, color: colors.orangeFonce, marginTop: 2 },
  details: { fontFamily: fonts.text, fontSize: 14, lineHeight: 20, color: colors.brunDoux, marginTop: 2 },
  tag: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.orange, borderRadius: 99, paddingVertical: 3, paddingHorizontal: 9 },
  tagText: { fontFamily: fonts.textBold, fontSize: 12, color: colors.brun },
});
