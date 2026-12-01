import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { pendingVideo, setPendingVideo } from '@/data/pendingVideo';
import { LocalVideo, MAX_SECONDS, megabytes, MIN_SECONDS, uploadSeconds, videoError } from '@/data/videos';
import { Btn } from '@/ui/Btn';
import { colors, fonts } from '@/ui/theme';
import { VideoGate } from '@/ui/VideoGate';
import { vendorText } from '@/ui/VendorStep';
import { cardShadow, pageText, VendorPage, vendorBack } from '@/ui/VendorPage';
import { VideoBox } from '@/video/VideoBox';

export default function VerifierVideo() {
  const [video] = useState(pendingVideo);
  return <VideoGate>{video ? <Verifier video={video} /> : <Redirect href="/vendeur/video/guide" />}</VideoGate>;
}

/** Vendeur 11 · Vérification de la durée et du poids (le recadrage fin demandera une version installable). */
function Verifier({ video }: { video: LocalVideo }) {
  const [measured, setMeasured] = useState<number | null>(null);
  const seconds = video.seconds ?? measured;
  const problem = videoError(seconds, video.size, video.mime);
  const ideal = seconds !== null && seconds >= 15 && seconds <= MAX_SECONDS;
  const redo = () => {
    setPendingVideo(null);
    vendorBack('/vendeur/video/guide');
  };

  return (
    <VendorPage
      title="Vérifie ta vidéo"
      subtitle="2 sur 3"
      onBack={redo}
      footer={
        <>
          <Btn
            label="Voir l’aperçu"
            block
            disabled={!!problem || seconds === null}
            onPress={() => {
              setPendingVideo({ ...video, seconds });
              router.push('/vendeur/video/apercu');
            }}
          />
          <Pressable accessibilityRole="button" accessibilityLabel="Choisir une autre vidéo" onPress={redo} style={styles.link}>
            <Text style={vendorText.link}>Choisir une autre vidéo</Text>
          </Pressable>
        </>
      }>
      <VideoBox uri={video.uri} label="Ta vidéo" contain style={styles.video} onDuration={(d) => setMeasured(Math.round(d))} />
      <Text style={[styles.duration, { color: problem ? colors.rougeFonce : ideal ? '#1F6E3F' : colors.brun }]}>
        {seconds === null ? 'Lecture de la durée…' : `${seconds} s${ideal ? ' · durée idéale' : ''}`}
      </Text>
      {problem && <Text accessibilityRole="alert" style={pageText.error}>{problem}</Text>}
      <View style={styles.card}>
        <Text style={vendorText.sub}>Pour les réseaux lents</Text>
        <Text style={pageText.body}>
          {video.size !== null
            ? `${megabytes(video.size)}. Envoi en ${uploadSeconds(video.size)} s environ sur un réseau lent.`
            : video.source === 'camera' ? 'Vidéo filmée dans l’application, déjà allégée.' : 'Le poids sera vérifié à l’envoi.'}
        </Text>
        <Text style={pageText.help}>
          Il faut entre {MIN_SECONDS} et {MAX_SECONDS} secondes.
          {video.source === 'import' && Platform.OS !== 'ios' ? ' Pour la raccourcir, utilise la galerie de ton téléphone.' : ''}
        </Text>
      </View>
    </VendorPage>
  );
}

const styles = StyleSheet.create({
  video: { height: 320, borderRadius: 24 },
  duration: { fontFamily: fonts.textBold, fontSize: 15, textAlign: 'center' },
  card: { backgroundColor: colors.blanc, borderRadius: 24, padding: 16, gap: 6, boxShadow: cardShadow },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
