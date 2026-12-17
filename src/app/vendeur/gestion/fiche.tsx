import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatPhone, isValidPhone, phoneDigits } from '@/data/me';
import { server } from '@/data/server';
import { isoDay, todayStatus, VendorSpace } from '@/data/space';
import { DAY_LABELS } from '@/data/vendor';
import { useSpaceState } from '@/state/space';
import { useNow } from '@/state/useNow';
import { Btn } from '@/ui/Btn';
import { Icon } from '@/ui/Icon';
import { Sheet } from '@/ui/Sheet';
import { SheetHead, sheetText } from '@/ui/SheetHead';
import { colors, fonts } from '@/ui/theme';
import { Toggle } from '@/ui/Toggle';
import { Field } from '@/ui/VendorStep';
import { cardShadow, pageText, Row, Rows, SpaceGate, useSend, VendorPage } from '@/ui/VendorPage';

export default function MaFiche() {
  return <SpaceGate>{(space) => <Fiche space={space} />}</SpaceGate>;
}

/** Vendeur 14 · Ma fiche */
function Fiche({ space }: { space: VendorSpace }) {
  const { spot } = space;
  const now = useNow();
  const status = todayStatus(spot, now);
  const { busy, error, send } = useSend();
  const { videos } = useSpaceState();
  const live = videos.filter((v) => v.status === 'approved').length;
  const [editingPhone, setEditingPhone] = useState(false);
  const green = status.open;

  return (
    <VendorPage title="Ma fiche" tab="Ma fiche">
      <View style={[styles.today, { borderColor: green ? '#2E9E5B' : colors.rouge }]}>
        <View style={styles.todayHead}>
          <View style={{ flex: 1 }}>
            <Text style={styles.kicker}>AUJOURD’HUI, {DAY_LABELS[now.getUTCDay()].toUpperCase()}</Text>
            <Text style={[styles.state, { color: green ? '#1F6E3F' : colors.rougeFonce }]}>{status.title}</Text>
          </View>
          <Toggle
            label="Spot ouvert"
            value={!status.forced}
            onChange={(open) => { if (!busy) void send(() => server().closeSpot(open ? null : isoDay(now))); }}
          />
        </View>
        <Text style={styles.explain}>
          {status.forced ? 'Les clients voient « Fermé ». Rallume pour revenir à tes horaires.' : 'Coupe ici pour afficher « Fermé » tout de suite. Les clients ne se déplacent pas pour rien.'}
        </Text>
      </View>
      {error && <Text accessibilityRole="alert" style={pageText.error}>{error}</Text>}

      <Rows>
        <Row first icon="home" label="Nom, commune, adresse" value={spot.pendingIdentity ? 'En vérification' : spot.name} onPress={() => router.push('/vendeur/gestion/coordonnees')} />
        <Row icon="phone" label="Téléphone et WhatsApp" value={spot.phone ? formatPhone(spot.phone) : 'Aucun'} onPress={() => setEditingPhone(true)} />
        <Row icon="clock" label="Horaires" onPress={() => router.push('/vendeur/gestion/horaires')} />
        <Row icon="list" label="Menu et prix" value={`${spot.menu.length} ${spot.menu.every((m) => !m.kind) ? (spot.menu.length > 1 ? 'plats' : 'plat') : spot.menu.length > 1 ? 'lignes' : 'ligne'}`} onPress={() => router.push('/vendeur/gestion/menu')} />
        <Row icon="zap" label="Offre du jour" onPress={() => router.push('/vendeur/gestion/offre')} />
        <Row icon="video" label="Vidéos" value={`${live} ${live > 1 ? 'publiées' : 'publiée'}`} onPress={() => router.push('/vendeur/video/galerie')} />
      </Rows>

      <Pressable accessibilityRole="button" accessibilityLabel="Voir ma fiche comme un client" onPress={() => router.push({ pathname: '/spot/[id]', params: { id: spot.id } })} style={styles.preview}>
        <Icon name="eye" size={18} color={colors.taupe} />
        <Text style={styles.previewText}>Voir ma fiche comme un client</Text>
      </Pressable>

      {editingPhone && <PhoneSheet current={spot.phone} onClose={() => setEditingPhone(false)} />}
    </VendorPage>
  );
}

function PhoneSheet({ current, onClose }: { current: string; onClose: () => void }) {
  const [phone, setPhone] = useState(current);
  const { busy, error, setError, send } = useSend();
  const submit = () => {
    if (phone && !isValidPhone(phone)) return setError('Entre un numéro à 10 chiffres qui commence par 0, ou laisse vide.');
    void send(() => server().savePhone(phone), onClose);
  };
  return (
    <Sheet visible onClose={onClose}>
      <SheetHead title="Numéro pour les clients" onClose={onClose} />
      <Text style={sheetText.body}>Visible par tout le monde sur ta fiche, pour les appels et WhatsApp.</Text>
      <Field label="Numéro (facultatif)" placeholder="10 chiffres" keyboardType="number-pad" maxLength={14} value={formatPhone(phone)} onChangeText={(t) => { setError(null); setPhone(phoneDigits(t)); }} />
      {error && <Text accessibilityRole="alert" style={pageText.error}>{error}</Text>}
      <Btn label={busy ? 'Envoi…' : 'Enregistrer le numéro'} block disabled={busy} onPress={submit} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  today: { backgroundColor: colors.blanc, borderRadius: 24, borderWidth: 2, padding: 16, gap: 8, boxShadow: cardShadow },
  todayHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  kicker: { fontFamily: fonts.textBold, fontSize: 12, color: colors.taupe },
  state: { fontFamily: fonts.display, fontSize: 22, lineHeight: 27 },
  explain: { fontFamily: fonts.textSemi, fontSize: 13, lineHeight: 19, color: colors.brunDoux },
  preview: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  previewText: { fontFamily: fonts.textBold, fontSize: 14, color: colors.taupe },
});
