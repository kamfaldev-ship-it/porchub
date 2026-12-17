import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ago, countedShares, filterReviews, MEDIA_COUNT, ratingShares, Review, REVIEW_FILTERS, ReviewFilter } from '@/data/details';
import { track } from '@/data/events';
import { formatRating, openStatus } from '@/data/logic';
import { block, isFavorite, markSeen, myName, myReviewOf } from '@/data/me';
import { isServerId } from '@/data/remote';
import { server } from '@/data/server';
import { useSpotReviews } from '@/state/useSpotReviews';
import { Spot } from '@/data/spots';
import { useSpot } from '@/state/spots';
import { back } from '@/nav';
import { useMe } from '@/state/me';
import { usePreferences } from '@/state/preferences';
import { useNow } from '@/state/useNow';
import { StatusBadge } from '@/ui/Badge';
import { OfferBanner } from '@/ui/OfferBanner';
import { SpotEssentials } from '@/ui/SpotEssentials';
import { useOffers } from '@/state/useOffers';
import { Btn } from '@/ui/Btn';
import { Chip } from '@/ui/Chip';
import { Icon, IconName } from '@/ui/Icon';
import { ListPicker } from '@/ui/ListPicker';
import { ReviewOptions } from '@/ui/ReviewOptions';
import { Sheet } from '@/ui/Sheet';
import { SpotNotFound } from '@/ui/SpotNotFound';
import { Stars } from '@/ui/Stars';
import { shareMessage } from '@/data/share';
import { haptic, Pop } from '@/ui/motion';
import { colors, fonts } from '@/ui/theme';
import { useMedia } from '@/video/useMedia';
import { VideoBox } from '@/video/VideoBox';

export default function FicheSpot() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const spot = useSpot(id);
  const { ready } = useMe();
  if (!spot) return <SpotNotFound />;
  return ready ? <Fiche key={spot.id} spot={spot} /> : <View style={{ flex: 1, backgroundColor: colors.creme }} />;
}

const mediaName = (i: number) => (i === 0 ? 'vidéo principale' : `média ${i + 1}`);
const mediaColor = (i: number) => (i % 2 ? '#EFE5D3' : '#F4EDE0');

const MINE = 'mon-avis';

/** 07 · Fiche plein écran : galerie, notes, avis */
function Fiche({ spot }: { spot: Spot }) {
  const insets = useSafeAreaInsets();
  const now = useNow();
  const offer = useOffers(now.getTime()).bySpot.get(spot.id);
  const [media, setMedia] = useState(0);
  const [filter, setFilter] = useState<ReviewFilter>('Tous');
  const { me, apply } = useMe();
  const { commune } = usePreferences();
  const [saving, setSaving] = useState(false);
  const [options, setOptions] = useState<Review | null>(null);
  const favorite = isFavorite(me, spot.id);
  const mine = myReviewOf(me, spot.id);

  useEffect(() => apply((m) => markSeen(m, spot.id)), [apply, spot.id]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- une seule vue par ouverture de la fiche.
  useEffect(() => track(spot, 'view'), [spot.id]);

  const others = useSpotReviews(spot);
  const own: Review[] = mine
    ? [{ id: MINE, authorId: MINE, author: myName(me) || 'Moi', commune, daysAgo: Math.max(0, Math.floor((now.getTime() - mine.updatedAt) / 86400000)), stars: mine.stars as Review['stars'], text: mine.text, useful: 0, reply: others.mineReply }]
    : [];
  const all = [...own, ...others.reviews];
  const write = () => {
    if (me.session) router.push({ pathname: '/spot/[id]/avis', params: { id: spot.id } });
    else router.push({ pathname: '/connexion', params: { avis: spot.id } });
  };
  // Mon avis reste en tête quand il correspond au filtre.
  const reviews = [...filterReviews(own, filter), ...filterReviews(others.reviews, filter)];
  // Les médias de démonstration ne concernent que les spots d'essai.
  const real = spot.isTest === false;
  const shares = real ? countedShares(all.map((r) => r.stars), spot.reviews) : ratingShares(spot);
  const videos = useMedia(spot);
  const video = real ? videos?.[Math.min(media, (videos?.length ?? 1) - 1)] : undefined;

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}>
        <View style={[styles.hero, { height: 220 + insets.top, backgroundColor: mediaColor(media) }]}>
          {video ? (
            // En mode économie de données, rien ne se lance tout seul.
            <VideoBox key={video.id} uri={video.url} label={video.caption || 'Vidéo du spot'} autoplay={!me.lite} style={StyleSheet.absoluteFill} />
          ) : (
            <Text style={styles.heroText}>{!real ? mediaName(media) : videos === null ? 'Chargement des vidéos…' : 'Pas encore de photo ni de vidéo'}</Text>
          )}
          <Round icon="chev-l" label="Retour" onPress={() => back()} style={{ left: 16, top: insets.top + 12 }} />
          <Round icon="upload" label="Partager ce spot" onPress={() => { haptic.tap(); void Share.share({ message: shareMessage(spot) }).catch(() => {}); }} style={{ right: 70, top: insets.top + 12 }} />
          <Round icon="heart" label={favorite ? 'Modifier les favoris' : 'Ajouter aux favoris'} active={favorite} onPress={() => setSaving(true)} style={{ right: 16, top: insets.top + 12 }} />
          {!real && (
            <View style={styles.counter}>
              <Text style={styles.counterText}>{media + 1} / {MEDIA_COUNT}</Text>
            </View>
          )}
        </View>

        <View style={styles.body}>
          {!!video?.caption && <Text style={styles.caption}>{video.caption}</Text>}
          {real && !!videos && videos.length > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              {videos.map((v, i) => (
                <Pressable key={v.id} accessibilityRole="button" accessibilityLabel={`Voir la vidéo ${i + 1}`} accessibilityState={{ selected: v.id === video?.id }} aria-selected={v.id === video?.id} onPress={() => setMedia(i)} style={[styles.thumb, { backgroundColor: mediaColor(i) }, v.id === video?.id && styles.thumbOn]}>
                  <Icon name="play" size={18} color={colors.taupe} filled />
                </Pressable>
              ))}
            </ScrollView>
          )}

          {!real && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {Array.from({ length: MEDIA_COUNT }, (_, i) => (
              <Pressable key={i} accessibilityRole="button" accessibilityLabel={`Afficher le média ${i + 1}`} accessibilityState={{ selected: i === media }} aria-selected={i === media} onPress={() => setMedia(i)} style={[styles.thumb, { backgroundColor: mediaColor(i) }, i === media && styles.thumbOn]}>
                {i === 0 && <Icon name="play" size={18} color={colors.taupe} filled />}
              </Pressable>
            ))}
          </ScrollView>}

          {offer && <OfferBanner offer={offer} now={now.getTime()} />}
          <Text accessibilityRole="header" style={styles.name}>{spot.name}</Text>
          <View style={{ flexDirection: 'row' }}>
            <StatusBadge open={openStatus(spot, now).open} />
          </View>
          <View style={styles.address}>
            <Icon name="pin" size={18} color={colors.taupe} />
            <Text style={styles.addressText}>{spot.address}</Text>
          </View>

          {/* L'essentiel d'abord, sans rien toucher : prix, plat phare, menu complet, horaires. */}
          <View style={{ marginTop: 14 }}>
            <SpotEssentials spot={spot} now={now} />
          </View>

          <Text accessibilityRole="header" style={[styles.heading, { marginTop: 22 }]}>Note des clients</Text>
          <View style={[styles.panel, styles.summary]}>
            <View style={{ alignItems: 'center' }}>
              <Text style={[styles.score, !spot.reviews && styles.fresh]}>{spot.reviews ? formatRating(spot.rating) : 'Nouveau'}</Text>
              <Stars value={spot.rating} size={14} />
              <Text style={styles.muted}>{spot.reviews} avis</Text>
            </View>
            <View style={{ flex: 1, gap: 6 }}>
              {shares?.map((share, i) => (
                <View key={i} accessible accessibilityLabel={`${5 - i} étoiles : ${share} %`} style={styles.barRow}>
                  <Text style={styles.barLabel}>{5 - i}</Text>
                  <View style={styles.track}>
                    <View style={[styles.fill, { width: `${share}%` }]} />
                  </View>
                </View>
              ))}
            </View>
          </View>

          <Btn label={mine ? 'Modifier mon avis' : 'Écrire un avis'} icon="pencil" kind="outline" block onPress={write} style={{ marginTop: 14 }} />

          <Text style={styles.heading}>Avis</Text>
          {all.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginBottom: 12 }}>
              {REVIEW_FILTERS.map((f) => (
                <Chip key={f} label={f} on={f === filter} onPress={() => setFilter(f)} />
              ))}
            </ScrollView>
          )}
          <View style={{ gap: 12 }}>
            {reviews.map((r) => (
              <ReviewCard key={r.id} review={r} lite={me.lite} onOptions={() => setOptions(r)} />
            ))}
          </View>
          {reviews.length === 0 && (
            <Text style={styles.empty}>{all.length ? 'Aucun avis avec ce filtre.' : others.loading ? 'Chargement des avis…' : others.failed ? 'Impossible de charger les avis pour le moment.' : 'Pas encore d’avis écrit. Sois la première personne !'}</Text>
          )}
          {others.failed && all.length > 0 && <Text style={styles.empty}>Impossible de charger les nouveaux avis pour le moment.</Text>}

          <Pressable accessibilityRole="button" accessibilityLabel="Appeler, itinéraire et infos" onPress={() => router.push({ pathname: '/spot/[id]/infos', params: { id: spot.id } })} style={styles.more}>
            <Text style={styles.moreText}>Appeler, itinéraire et infos</Text>
          </Pressable>
        </View>
      </ScrollView>

      {saving && (
        <Sheet visible onClose={() => setSaving(false)}>
          <ListPicker spot={spot} onClose={() => setSaving(false)} />
        </Sheet>
      )}
      {options && (
        <ReviewOptions
          author={options.author}
          onReport={(reason) => server().report(spot.id, reason, options.id)}
          onBlock={() => {
            const who = { id: options.authorId, name: options.author };
            apply((m) => block(m, who));
            // Masqué tout de suite ; l'envoi est repris au prochain chargement s'il échoue.
            if (me.session && isServerId(who.id)) void server().block(who);
          }}
          onClose={() => setOptions(null)}
        />
      )}
    </View>
  );
}

function ReviewCard({ review, lite, onOptions }: { review: Review; lite: boolean; onOptions: () => void }) {
  const [voted, setVoted] = useState(false);
  const useful = review.useful + (voted ? 1 : 0);
  return (
    <View style={styles.panel}>
      <View style={styles.reviewHead}>
        <View style={styles.avatar}>
          <Text style={styles.initials}>{review.author.replace(/[^\p{Lu}]/gu, '')}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.author}>{review.author}</Text>
          <Text style={styles.muted}>{[ago(review.daysAgo), review.commune, review.example && 'avis d’exemple'].filter(Boolean).join(' · ')}</Text>
        </View>
        <Stars value={review.stars} size={14} />
      </View>
      {!!review.text && <Text style={styles.reviewText}>{review.text}</Text>}
      {review.photo && !lite && (
        <View style={styles.photo}>
          <Text style={styles.muted}>photo de l’avis</Text>
        </View>
      )}
      {review.reply && (
        <View style={styles.reply}>
          <Text style={styles.author}>Réponse du spot</Text>
          <Text style={styles.reviewText}>{review.reply}</Text>
        </View>
      )}
      {review.id === MINE ? (
        <Text style={styles.mine}>{server().online ? 'Ton avis' : 'Ton avis · visible seulement sur ce téléphone (mode test)'}</Text>
      ) : (
        <View style={styles.reviewFoot}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Utile (${useful}), avis de ${review.author}`} accessibilityState={{ selected: voted }} aria-selected={voted} onPress={() => setVoted((v) => !v)} style={styles.useful}>
            <Text style={[styles.usefulText, voted && { color: colors.orangeFonce }]}>Utile ({useful})</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Signaler ou bloquer ${review.author}`} onPress={onOptions} style={styles.flag}>
            <Text style={styles.usefulText}>Signaler</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const Round = ({ icon, label, onPress, style, active }: { icon: IconName; label: string; onPress: () => void; style: object; active?: boolean }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.round, style]}>
    <Pop trigger={active}>
      <Icon name={icon} color={active ? colors.orange : colors.brun} filled={active} />
    </Pop>
  </Pressable>
);

const card = '0px 4px 14px rgba(58,26,20,0.08)';
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.creme },
  hero: { alignItems: 'center', justifyContent: 'center' },
  heroText: { fontFamily: fonts.textSemi, fontSize: 13, color: colors.taupe },
  round: { position: 'absolute', width: 44, height: 44, borderRadius: 99, backgroundColor: colors.blanc, alignItems: 'center', justifyContent: 'center', boxShadow: '0px 4px 12px rgba(58,26,20,0.18)' },
  counter: { position: 'absolute', right: 16, bottom: 14, backgroundColor: colors.brun, borderRadius: 99, paddingVertical: 3, paddingHorizontal: 10 },
  counterText: { fontFamily: fonts.textBold, fontSize: 12, color: colors.creme },
  body: { paddingHorizontal: 20, paddingTop: 16 },
  thumb: { width: 76, height: 76, borderRadius: 16, borderWidth: 3, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  thumbOn: { borderColor: colors.orange },
  caption: { fontFamily: fonts.textSemi, fontSize: 14, color: colors.brunDoux, marginBottom: 10 },
  name: { fontFamily: fonts.display, fontSize: 30, lineHeight: 34, color: colors.brun, marginTop: 18, marginBottom: 8 },
  address: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  addressText: { flex: 1, fontFamily: fonts.textSemi, fontSize: 15, color: colors.brunDoux },
  panel: { backgroundColor: colors.blanc, borderRadius: 24, padding: 16, boxShadow: card },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 18 },
  score: { fontFamily: fonts.display, fontSize: 52, color: colors.brun },
  fresh: { fontSize: 24, lineHeight: 40 },
  muted: { fontFamily: fonts.textSemi, fontSize: 13, color: colors.taupe, marginTop: 2 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  barLabel: { width: 9, fontFamily: fonts.textBold, fontSize: 13, color: colors.brun },
  track: { flex: 1, height: 8, borderRadius: 99, backgroundColor: '#F4EDE0', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 99, backgroundColor: '#F5B82E' },
  heading: { fontFamily: fonts.display, fontSize: 22, color: colors.brun, marginTop: 24, marginBottom: 10 },
  reviewHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 99, backgroundColor: colors.orange, alignItems: 'center', justifyContent: 'center' },
  initials: { fontFamily: fonts.display, fontSize: 16, color: colors.brun },
  author: { fontFamily: fonts.display, fontSize: 16, color: colors.brun },
  reviewText: { fontFamily: fonts.text, fontSize: 15, lineHeight: 22, color: colors.brun, marginTop: 8 },
  photo: { height: 90, borderRadius: 16, backgroundColor: '#F4EDE0', alignItems: 'center', justifyContent: 'center', marginTop: 10 },
  reply: { marginTop: 10, borderLeftWidth: 3, borderLeftColor: colors.orange, paddingLeft: 12 },
  reviewFoot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  flag: { minHeight: 44, minWidth: 64, alignItems: 'flex-end', justifyContent: 'center' },
  mine: { fontFamily: fonts.textBold, fontSize: 13, color: colors.orangeFonce, marginTop: 10 },
  useful: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center', paddingRight: 16 },
  usefulText: { fontFamily: fonts.textBold, fontSize: 14, color: colors.taupe },
  empty: { fontFamily: fonts.textSemi, fontSize: 15, color: colors.taupe, textAlign: 'center', paddingVertical: 12 },
  more: { minHeight: 56, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  moreText: { fontFamily: fonts.textBold, fontSize: 16, color: colors.orangeFonce },
});
