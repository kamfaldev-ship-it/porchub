import { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { initials } from '@/data/me';
import { timeAgo, VendorReview } from '@/data/space';
import { Stars } from './Stars';
import { colors, fonts } from './theme';
import { cardShadow } from './VendorPage';

export function VendorReviewCard({ review, now, spotName, children }: { review: VendorReview; now: Date; spotName?: string; children?: ReactNode }) {
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.avatar}>
          <Text style={styles.initials}>{initials(review.author)}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.author}>{review.author}</Text>
          <Text style={styles.when}>{[timeAgo(review.createdAt, now), review.commune].filter(Boolean).join(' · ')}</Text>
        </View>
        <Stars value={review.stars} size={13} />
      </View>
      <Text style={[styles.text, !review.text && { color: colors.taupe }]}>{review.text || 'Note sans commentaire.'}</Text>
      {!!review.reply && spotName && (
        <View style={styles.reply}>
          <Text style={styles.replyTitle}>Réponse de {spotName}</Text>
          <Text style={styles.replyText}>{review.reply}</Text>
        </View>
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.blanc, borderRadius: 24, padding: 16, gap: 10, boxShadow: cardShadow },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 99, backgroundColor: colors.orange, alignItems: 'center', justifyContent: 'center' },
  initials: { fontFamily: fonts.display, fontSize: 16, color: colors.brun },
  author: { fontFamily: fonts.display, fontSize: 16, color: colors.brun },
  when: { fontFamily: fonts.textSemi, fontSize: 13, color: colors.taupe },
  text: { fontFamily: fonts.text, fontSize: 15, lineHeight: 22, color: colors.brun },
  reply: { backgroundColor: '#FFE9DC', borderRadius: 16, padding: 12, gap: 2 },
  replyTitle: { fontFamily: fonts.textBold, fontSize: 13, color: colors.orangeFonce },
  replyText: { fontFamily: fonts.textSemi, fontSize: 14, lineHeight: 20, color: colors.brun },
});
