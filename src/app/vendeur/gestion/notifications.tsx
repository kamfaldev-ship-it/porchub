import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Notice, notices, timeAgo, VendorSpace } from '@/data/space';
import { videoNotices } from '@/data/videos';
import { useSpaceState } from '@/state/space';
import { useNow } from '@/state/useNow';
import { AlertsRow } from '@/ui/AlertsRow';
import { Icon } from '@/ui/Icon';
import { colors, fonts } from '@/ui/theme';
import { cardShadow, Empty, SpaceGate, VendorPage, vendorBack } from '@/ui/VendorPage';

export default function NotificationsVendeur() {
  return <SpaceGate>{(space) => <Notifications space={space} />}</SpaceGate>;
}

/** Vendeur 34 · Notifications */
function Notifications({ space }: { space: VendorSpace }) {
  const now = useNow();
  const { seenAt, markSeen, videos } = useSpaceState();
  // Les points restent affichés pendant la visite, même une fois la liste marquée lue.
  const [before] = useState(seenAt);
  const list = notices(space, videoNotices(videos));
  const newest = list[0]?.at ?? 0;
  useEffect(() => {
    if (newest) markSeen(newest);
  }, [newest, markSeen]);

  const open = (n: Notice) => {
    if (n.reviewId) router.push({ pathname: '/vendeur/gestion/repondre', params: { avis: n.reviewId } });
    else if (n.videoId) router.push({ pathname: '/vendeur/video/statut', params: { id: n.videoId } });
    else router.push({ pathname: '/spot/[id]', params: { id: space.spot.id } });
  };

  return (
    <VendorPage title="Notifications" onBack={() => vendorBack('/vendeur/gestion/compte')}>
      <AlertsRow style={styles.setting} />
      {list.length === 0 && <Empty mood="content" title="Rien de nouveau" text="Les nouveaux avis et les réponses sur tes vidéos apparaîtront ici." />}
      {list.map((n) => (
        <Pressable key={n.id} accessibilityRole="button" accessibilityLabel={`${n.text}${n.at > before ? ', nouveau' : ''}`} onPress={() => open(n)} style={styles.card}>
          <View style={styles.icon}>
            <Icon name={n.icon} size={20} color={colors.orangeFonce} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.text}>{n.text}</Text>
            <Text style={styles.when}>{timeAgo(n.at, now)}</Text>
          </View>
          {n.at > before && <View style={styles.dot} />}
        </Pressable>
      ))}
    </VendorPage>
  );
}

const styles = StyleSheet.create({
  setting: { backgroundColor: colors.blanc, borderRadius: 22, paddingHorizontal: 14, boxShadow: cardShadow },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, backgroundColor: colors.blanc, borderRadius: 22, padding: 14, boxShadow: cardShadow },
  icon: { width: 42, height: 42, borderRadius: 99, backgroundColor: colors.peche, alignItems: 'center', justifyContent: 'center' },
  text: { fontFamily: fonts.textBold, fontSize: 14, lineHeight: 20, color: colors.brun },
  when: { fontFamily: fonts.textSemi, fontSize: 13, color: colors.taupe },
  dot: { width: 9, height: 9, borderRadius: 99, backgroundColor: colors.orange },
});
