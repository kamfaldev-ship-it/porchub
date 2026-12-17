import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { auth } from '@/auth';
import { accountLabel, initials, signOut } from '@/data/me';
import { notices, unreadCount, VendorSpace } from '@/data/space';
import { videoNotices } from '@/data/videos';
import { goTo } from '@/nav';
import { useMe } from '@/state/me';
import { useSpaceState } from '@/state/space';
import { useMySpots } from '@/state/useMySpots';
import { Btn } from '@/ui/Btn';
import { unregisterPush } from '@/lib/push';
import { ProfilePhoto } from '@/ui/ProfilePhoto';
import { Sheet } from '@/ui/Sheet';
import { SheetHead, sheetText } from '@/ui/SheetHead';
import { colors, fonts } from '@/ui/theme';
import { cardShadow, Row, Rows, SpaceGate, VendorPage } from '@/ui/VendorPage';

export default function CompteVendeurPage() {
  return <SpaceGate>{(space) => <Compte space={space} />}</SpaceGate>;
}

/** Vendeur 33 · Compte */
function Compte({ space }: { space: VendorSpace }) {
  const { me, apply } = useMe();
  const { seenAt, videos } = useSpaceState();
  const { spots } = useMySpots();
  const [leaving, setLeaving] = useState(false);
  const unread = unreadCount(notices(space, videoNotices(videos)), seenAt);
  const logout = () => {
    setLeaving(false);
    void unregisterPush().finally(() => auth().signOut());
    goTo('/profil');
    apply(signOut);
  };

  return (
    <VendorPage title="Compte" tab="Compte">
      <View style={styles.who}>
        <ProfilePhoto initials={initials(space.spot.name)} size={64} />
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{space.spot.name}</Text>
          {me.session && <Text style={styles.phone}>{accountLabel(me.session)}</Text>}
        </View>
      </View>
      <Rows>
        <Row first icon="map" label="Mes spots" value={spots ? String(spots.length) : undefined} onPress={() => router.push('/vendeur/spots')} />
        <Row icon="bell" label="Notifications" value={unread ? String(unread) : undefined} onPress={() => router.push('/vendeur/gestion/notifications')} />
        <Row icon="help" label="Aide et contact" onPress={() => router.push('/vendeur/gestion/aide')} />
        <Row icon="file" label="Conditions et confidentialité" onPress={() => router.push('/vendeur/gestion/conditions')} />
        <Row icon="map" label="Revenir à l’application client" onPress={() => goTo('/accueil')} />
        <Row icon="logout" label="Se déconnecter" danger onPress={() => setLeaving(true)} />
      </Rows>
      {leaving && (
        <Sheet visible onClose={() => setLeaving(false)}>
          <SheetHead title="Se déconnecter ?" onClose={() => setLeaving(false)} />
          <Text style={sheetText.body}>Ton spot reste en ligne. Il te faudra ton numéro et ton mot de passe pour revenir.</Text>
          <Btn label="Oui, me déconnecter" kind="danger" block onPress={logout} />
          <Btn label="Annuler" kind="ghost" block onPress={() => setLeaving(false)} />
        </Sheet>
      )}
    </VendorPage>
  );
}

const styles = StyleSheet.create({
  who: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.blanc, borderRadius: 24, padding: 16, boxShadow: cardShadow },
  avatar: { width: 56, height: 56, borderRadius: 99, backgroundColor: colors.orange, alignItems: 'center', justifyContent: 'center' },
  initials: { fontFamily: fonts.display, fontSize: 20, color: colors.brun },
  name: { fontFamily: fonts.display, fontSize: 19, color: colors.brun },
  phone: { fontFamily: fonts.textSemi, fontSize: 13, color: colors.taupe },
});
