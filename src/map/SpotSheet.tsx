import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { distanceMeters, formatDistance, formatHour, formatPrice, formatRating, LatLng, openStatus } from '@/data/logic';
import { track } from '@/data/events';
import { isFavorite, markSeen } from '@/data/me';
import { Pop } from '@/ui/motion';
import type { Spot } from '@/data/spots';
import { useMe } from '@/state/me';
import { StatusBadge } from '@/ui/Badge';
import { Btn } from '@/ui/Btn';
import { Icon } from '@/ui/Icon';
import { ListPicker } from '@/ui/ListPicker';
import { Sheet } from '@/ui/Sheet';
import { Toast } from '@/ui/Toast';
import { useContact } from '@/ui/useContact';
import { colors, fonts } from '@/ui/theme';
import { priceRange } from '@/ui/SpotItem';
import { useMedia } from '@/video/useMedia';
import { VideoBox } from '@/video/VideoBox';

type Props = {
  spot: Spot | null;
  origin: LatLng;
  now: Date;
  onClose: () => void;
  /** Absent hors connexion : la fiche complète n'est alors pas proposée. */
  onFull?: (spot: Spot) => void;
};

/** 06 · Fiche rapide d'un spot */
export function SpotSheet({ spot, ...props }: Props) {
  return spot ? <Content key={spot.id} spot={spot} {...props} /> : null;
}

function Content({ spot, origin, now, onClose, onFull }: Props & { spot: Spot }) {
  const { toast, call, whatsapp, directions } = useContact(spot);
  const status = openStatus(spot, now);
  const { me, apply } = useMe();
  const favorite = isFavorite(me, spot.id);
  const videos = useMedia(spot);
  const video = spot.isTest === false ? videos?.[0] : undefined;
  // Le choix des listes remplace le contenu : pas de deuxième fenêtre par-dessus la première (fragile sur iOS).
  const [saving, setSaving] = useState(false);

  useEffect(() => apply((m) => markSeen(m, spot.id)), [apply, spot.id]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- une seule vue par ouverture.
  useEffect(() => track(spot, 'view'), [spot.id]);

  if (saving)
    return (
      <Sheet visible onClose={() => setSaving(false)}>
        <ListPicker spot={spot} onClose={() => setSaving(false)} />
      </Sheet>
    );

  return (
    <Sheet visible onClose={onClose}>
      <View style={styles.video}>
        {video ? (
          <VideoBox key={video.id} uri={video.url} label={video.caption || 'Vidéo du spot'} autoplay={!me.lite} style={[StyleSheet.absoluteFill, styles.player]} />
        ) : (
          <Text style={styles.videoText}>{spot.isTest !== false ? 'vidéo du spot' : videos === null ? 'Chargement de la vidéo…' : 'Pas encore de vidéo'}</Text>
        )}
        {spot.isTest !== false && (
          <>
            <View style={styles.autoplay}>
              <View style={styles.dot} />
              <Text style={styles.autoplayText}>Lecture auto</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Son" onPress={() => toast.show('Pas encore de vidéo pour ce spot de test.')} style={styles.sound}>
              <Icon name="volume" size={20} color={colors.blanc} />
            </Pressable>
          </>
        )}
        <Pressable accessibilityRole="button" accessibilityLabel="Fermer" onPress={onClose} style={styles.close}>
          <Icon name="x" size={20} />
        </Pressable>
      </View>
      <View style={styles.titleRow}>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={styles.name}>{spot.name}</Text>
          <View style={styles.inline}>
            <View style={{ flexDirection: 'row', gap: 2 }}>
              {[0, 1, 2, 3, 4].map((i) => (
                <Icon key={i} name="star" size={18} filled color={i < Math.round(spot.rating) ? '#F5B82E' : colors.sable} />
              ))}
            </View>
            <Text style={styles.rating}>{spot.reviews ? formatRating(spot.rating) : 'Nouveau'}</Text>
            <Text style={styles.muted}>{spot.reviews ? `${spot.reviews} avis` : 'Pas encore d’avis'}</Text>
          </View>
        </View>
        <StatusBadge open={status.open} />
      </View>
      <View style={{ gap: 6 }}>
        <View style={styles.inline}>
          <Icon name="clock" size={18} color={colors.taupe} />
          <Text style={styles.info}>{status.open ? `Ouvert jusqu'à ${formatHour(status.until!)}` : 'Fermé pour le moment'} · {formatDistance(distanceMeters(origin, spot))}</Text>
        </View>
        <View style={styles.inline}>
          <Icon name="pin" size={18} color={colors.taupe} />
          <Text style={styles.info}>{spot.address}</Text>
        </View>
        <Text style={styles.price}>{priceRange(spot)}</Text>
      </View>
      <View style={spot.dishes.length === 0 && { display: 'none' }}>
        <Text style={styles.kicker}>Plats phares</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {spot.dishes.map((d) => (
            <View key={d.name} style={styles.dish}>
              <Text style={styles.dishText}>{d.name} · {formatPrice(d.price)} F</Text>
            </View>
          ))}
        </ScrollView>
      </View>
      <Toast message={toast.message} />
      <View style={styles.actions}>
        <Btn label="Appeler" icon="phone" style={styles.action} onPress={call} />
        <Btn label="WhatsApp" icon="msg" kind="wa" style={styles.action} onPress={whatsapp} />
      </View>
      <View style={styles.actions}>
        <Btn label="Itinéraire" icon="nav" kind="dark" style={styles.action} onPress={directions} />
        <Pressable accessibilityRole="button" accessibilityLabel={favorite ? 'Modifier les favoris' : 'Ajouter aux favoris'} onPress={() => setSaving(true)} style={styles.fav}>
          <Pop trigger={favorite}>
            <Icon name="heart" color={favorite ? colors.orange : colors.brun} filled={favorite} />
          </Pop>
        </Pressable>
      </View>
      {onFull && (
        <Pressable accessibilityRole="button" accessibilityLabel="Voir la fiche complète" onPress={() => onFull(spot)} style={styles.full}>
          <Text style={styles.fullText}>Voir la fiche complète</Text>
        </Pressable>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  video: { height: 176, borderRadius: 22, backgroundColor: '#F4EDE0', alignItems: 'center', justifyContent: 'center' },
  player: { borderRadius: 22 },
  videoText: { fontFamily: fonts.textSemi, fontSize: 13, color: colors.taupe },
  autoplay: { position: 'absolute', left: 12, top: 12, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.brun, borderRadius: 99, paddingVertical: 4, paddingHorizontal: 10 },
  autoplayText: { fontFamily: fonts.textBold, fontSize: 12, color: colors.creme },
  dot: { width: 7, height: 7, borderRadius: 99, backgroundColor: colors.orange },
  sound: { position: 'absolute', right: 10, bottom: 10, width: 44, height: 44, borderRadius: 99, backgroundColor: 'rgba(58,26,20,0.85)', alignItems: 'center', justifyContent: 'center' },
  close: { position: 'absolute', right: 10, top: 10, width: 44, height: 44, borderRadius: 99, backgroundColor: colors.blanc, alignItems: 'center', justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  name: { fontFamily: fonts.display, fontSize: 26, color: colors.brun },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  rating: { fontFamily: fonts.display, fontSize: 16, color: colors.brun },
  muted: { fontFamily: fonts.textSemi, fontSize: 14, color: colors.taupe },
  info: { flex: 1, fontFamily: fonts.textSemi, fontSize: 15, color: colors.brunDoux },
  price: { fontFamily: fonts.display, fontSize: 17, color: colors.brun, marginTop: 2 },
  kicker: { fontFamily: fonts.textBold, fontSize: 13, color: colors.taupe, letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 8 },
  dish: { backgroundColor: colors.blanc, borderWidth: 2, borderColor: colors.sable, borderRadius: 99, paddingVertical: 6, paddingHorizontal: 14 },
  dishText: { fontFamily: fonts.textBold, fontSize: 14, color: colors.brun },
  actions: { flexDirection: 'row', gap: 10 },
  action: { flex: 1, paddingHorizontal: 10 },
  fav: { width: 52, height: 52, borderRadius: 99, borderWidth: 2, borderColor: colors.brun, alignItems: 'center', justifyContent: 'center' },
  full: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  fullText: { fontFamily: fonts.textBold, fontSize: 16, color: colors.orangeFonce, textDecorationLine: 'underline' },
});
