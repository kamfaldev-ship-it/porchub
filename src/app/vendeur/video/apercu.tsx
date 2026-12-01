import { Redirect, router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { pendingVideo, setPendingVideo } from '@/data/pendingVideo';
import { server } from '@/data/server';
import { LocalVideo, MAX_CAPTION } from '@/data/videos';
import { useMySpot } from '@/state/useMySpot';
import { Btn } from '@/ui/Btn';
import { Icon } from '@/ui/Icon';
import { colors, fonts } from '@/ui/theme';
import { VideoGate } from '@/ui/VideoGate';
import { Field, vendorText } from '@/ui/VendorStep';
import { cardShadow, pageText, VendorPage, vendorBack } from '@/ui/VendorPage';
import { VideoBox } from '@/video/VideoBox';

export default function ApercuVideo() {
  const [video] = useState(pendingVideo);
  return <VideoGate>{video?.seconds ? <Apercu video={video} seconds={video.seconds} /> : <Redirect href="/vendeur/video/guide" />}</VideoGate>;
}

/** Vendeur 12 · Aperçu avant envoi */
function Apercu({ video, seconds }: { video: LocalVideo; seconds: number }) {
  const { spot } = useMySpot();
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sending = useRef(false);

  const publish = async () => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    const result = await server().uploadVideo(video, caption.trim(), seconds);
    sending.current = false;
    if (!result.ok) {
      setBusy(false);
      return setError(result.message);
    }
    setPendingVideo(null);
    router.replace({ pathname: '/vendeur/video/statut', params: result.id ? { id: result.id } : {} });
  };

  return (
    <VendorPage
      title="Aperçu"
      subtitle="3 sur 3"
      onBack={() => { if (!busy) vendorBack('/vendeur/video/guide'); }}
      footer={
        <>
          {error && <Text accessibilityRole="alert" style={pageText.error}>{error}</Text>}
          {busy && <Text accessibilityLiveRegion="polite" style={pageText.help}>Envoi en cours. Garde l’application ouverte.</Text>}
          <Btn label={busy ? 'Envoi…' : 'Envoyer la vidéo'} icon="upload" block disabled={busy} onPress={() => { void publish(); }} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refaire"
            disabled={busy}
            onPress={() => {
              setPendingVideo(null);
              router.dismissTo('/vendeur/video/guide');
            }}
            style={styles.link}>
            <Text style={vendorText.link}>Refaire</Text>
          </Pressable>
        </>
      }>
      <Text style={pageText.help}>Voilà comment les clients vont la voir.</Text>
      <VideoBox uri={video.uri} label="Aperçu de ta vidéo" autoplay style={styles.video} />
      {spot && <Text style={styles.name}>{spot.draft.name}</Text>}
      <Field label="Légende (facultatif)" placeholder="Porc braisé du jour, 3 500 F" maxLength={MAX_CAPTION} value={caption} onChangeText={(t) => { setError(null); setCaption(t); }} />
      <View style={styles.card}>
        <Text style={vendorText.sub}>Avant d’envoyer, vérifie</Text>
        {['Le plat et l’enseigne sont visibles', 'Les prix sont visibles ou dits à voix haute', `Durée de ${seconds} secondes`].map((line) => (
          <View key={line} style={styles.check}>
            <View style={styles.tick}>
              <Icon name="check" size={16} color="#1F6E3F" />
            </View>
            <Text style={styles.checkText}>{line}</Text>
          </View>
        ))}
      </View>
    </VendorPage>
  );
}

const styles = StyleSheet.create({
  video: { height: 240, borderRadius: 24 },
  name: { fontFamily: fonts.display, fontSize: 22, color: colors.brun },
  card: { backgroundColor: colors.blanc, borderRadius: 24, padding: 16, gap: 10, boxShadow: cardShadow },
  check: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tick: { width: 28, height: 28, borderRadius: 99, backgroundColor: '#E2F3E8', alignItems: 'center', justifyContent: 'center' },
  checkText: { flex: 1, fontFamily: fonts.textSemi, fontSize: 14, color: colors.brun },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
