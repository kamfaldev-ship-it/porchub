import { StyleSheet, Text, View } from 'react-native';
import { useMedia } from '@/video/useMedia';
import { VideoStill } from '@/video/VideoBox';
import { formatDistance, formatPrice, formatRating } from '@/data/logic';
import { isFavorite } from '@/data/me';
import type { Spot } from '@/data/spots';
import { useMe } from '@/state/me';
import { discountLabel, Offer } from '@/data/offers';
import { StatusBadge } from './Badge';
import { OfferTag } from './OfferBanner';
import { Icon } from './Icon';
import { Appear, Pop, Press, stagger } from './motion';
import { colors, fonts } from './theme';

export const priceRange = (s: Spot) => `${formatPrice(s.priceMin)} – ${formatPrice(s.priceMax)} F`;

type Props = { spot: Spot; open: boolean; distance: number; video?: boolean; onPress: () => void; index?: number; offer?: Offer };

/** Carte de spot (SpotItem.dc.html), avec ou sans vignette vidéo. */
export function SpotItem({ spot, open, distance, video, onPress, index, offer }: Props) {
  const { me } = useMe();
  const favorite = isFavorite(me, spot.id);
  const showThumb = Boolean(video) && !me.lite;
  const media = useMedia(spot, showThumb);
  const cover = media?.[0]?.url;
  return (
    <Appear delay={stagger(index)}>
    <Press scaleTo={0.97} accessibilityRole="button" accessibilityLabel={`Voir ${spot.name}`} onPress={onPress} style={styles.card}>
      {showThumb && (
        // La première image de la première vidéo publiée ; sans vidéo, un emplacement calme, sans faux bouton lecture.
        <View testID={cover ? 'vignette-video' : 'vignette-vide'} style={styles.thumb}>
          {cover ? <VideoStill uri={cover} style={StyleSheet.absoluteFill} /> : null}
          {cover ? (
            <View style={styles.play}>
              <Icon name="play" size={14} color={colors.blanc} filled />
            </View>
          ) : media?.length === 0 ? (
            <Icon name="video" size={28} color={colors.sable} />
          ) : null}
        </View>
      )}
      <View style={styles.content}>
        <View style={styles.line}>
          <Text numberOfLines={2} style={styles.name}>{spot.name}</Text>
          {/* Repère seulement : on ajoute aux favoris depuis la fiche. */}
          <View testID={favorite ? 'coeur-plein' : 'coeur-vide'}>
            <Pop trigger={favorite}>
              <Icon name="heart" color={favorite ? colors.orange : colors.taupe} filled={favorite} />
            </Pop>
          </View>
        </View>
        <View style={styles.meta}>
          <Icon name="star" size={16} color="#F5B82E" filled />
          <Text style={styles.rating}>{spot.reviews ? formatRating(spot.rating) : 'Nouveau'}</Text>
          <Text style={styles.muted}>{spot.reviews ? `(${spot.reviews}) · ` : '· '}{formatDistance(distance)}</Text>
        </View>
        <View style={styles.meta}>
          <StatusBadge open={open} />
          <Text style={styles.price}>{priceRange(spot)}</Text>
        </View>
        {offer && <View accessibilityLabel={`Offre du jour : ${offer.title}, ${discountLabel(offer)}`}><OfferTag label={`Offre ${discountLabel(offer)}`} /></View>}
      </View>
    </Press>
    </Appear>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', gap: 12, backgroundColor: colors.blanc, borderRadius: 24, padding: 10, boxShadow: '0px 4px 14px rgba(58,26,20,0.12)' },
  thumb: { width: 92, minHeight: 92, borderRadius: 18, backgroundColor: '#F1E8D8', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  play: { width: 32, height: 32, borderRadius: 99, backgroundColor: 'rgba(58,26,20,0.85)', alignItems: 'center', justifyContent: 'center' },
  content: { flex: 1, gap: 5, justifyContent: 'center', paddingHorizontal: 4 },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  name: { flex: 1, fontFamily: fonts.display, fontSize: 18, lineHeight: 21, color: colors.brun },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  rating: { fontFamily: fonts.textBold, fontSize: 14, color: colors.brun },
  muted: { fontFamily: fonts.textSemi, fontSize: 14, color: colors.taupe },
  price: { fontFamily: fonts.textSemi, fontSize: 14, color: colors.brunDoux, marginLeft: 2 },
});
