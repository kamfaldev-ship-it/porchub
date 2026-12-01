import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { setPendingVideo } from '@/data/pendingVideo';
import { Quality, QUALITIES } from '@/data/videos';
import { Btn } from '@/ui/Btn';
import { Chip } from '@/ui/Chip';
import { Icon, IconName } from '@/ui/Icon';
import { colors, fonts } from '@/ui/theme';
import { VideoGate } from '@/ui/VideoGate';
import { vendorText } from '@/ui/VendorStep';
import { cardShadow, pageText, VendorPage, vendorBack } from '@/ui/VendorPage';
import { pickVideo } from '@/video/pick';

const TIPS: { icon: IconName; title: string; body: string }[] = [
  { icon: 'camera', title: '1. Le cadre', body: 'Téléphone à la verticale. Montre ton plat et ton enseigne.' },
  { icon: 'wallet', title: '2. Les prix', body: 'Filme ton ardoise ou ton menu, ou dis les prix à voix haute.' },
  { icon: 'heart', title: '3. L’ambiance', body: 'Un sourire, la fumée du grill, du monde. Ça donne faim.' },
  { icon: 'clock', title: '4. 15 à 30 secondes', body: 'Court, c’est mieux. Les clients regardent sur réseau lent.' },
];

export default function GuideVideo() {
  return (
    <VideoGate>
      <Guide />
    </VideoGate>
  );
}

/** Vendeur 09 · Guide pour bien filmer */
function Guide() {
  const [quality, setQuality] = useState<Quality>('econome');
  const [error, setError] = useState<string | null>(null);
  const picking = useRef(false);

  const importVideo = async () => {
    if (picking.current) return;
    picking.current = true;
    setError(null);
    try {
      const video = await pickVideo();
      if (video) {
        setPendingVideo(video);
        router.push('/vendeur/video/verifier');
      }
    } catch {
      setError('Impossible d’ouvrir tes vidéos. Vérifie l’autorisation dans les réglages du téléphone.');
    } finally {
      picking.current = false;
    }
  };

  return (
    <VendorPage
      title="Ta vidéo"
      subtitle="1 sur 3"
      onBack={() => vendorBack('/vendeur/video/galerie')}
      footer={
        <>
          {error && <Text accessibilityRole="alert" style={pageText.error}>{error}</Text>}
          <Btn label="Filmer maintenant" icon="video" block onPress={() => router.push({ pathname: '/vendeur/video/filmer', params: { qualite: quality } })} />
          <Pressable accessibilityRole="button" accessibilityLabel="Importer une vidéo" onPress={() => { void importVideo(); }} style={styles.link}>
            <Text style={vendorText.link}>Importer une vidéo</Text>
          </Pressable>
        </>
      }>
      <Text accessibilityRole="header" style={styles.heading}>Filme ton spot en 4 conseils.</Text>
      <Text style={pageText.body}>Pas besoin de matériel : ton téléphone suffit.</Text>
      {TIPS.map((tip) => (
        <View key={tip.title} style={styles.card}>
          <View style={styles.icon}>
            <Icon name={tip.icon} size={20} color={colors.orangeFonce} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{tip.title}</Text>
            <Text style={styles.body}>{tip.body}</Text>
          </View>
        </View>
      ))}
      <Text style={vendorText.sub}>Qualité en filmant</Text>
      <View style={vendorText.chips}>
        {(Object.keys(QUALITIES) as Quality[]).map((q) => (
          <Chip key={q} label={QUALITIES[q].label} on={q === quality} onPress={() => setQuality(q)} />
        ))}
      </View>
      <Text style={pageText.help}>
        {Platform.OS === 'ios' ? 'Pour une vidéo importée, ton iPhone te laisse la raccourcir.' : 'Une vidéo importée est envoyée telle quelle : choisis-en une courte.'}
      </Text>
    </VendorPage>
  );
}

const styles = StyleSheet.create({
  heading: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32, color: colors.brun },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.blanc, borderRadius: 22, padding: 14, boxShadow: cardShadow },
  icon: { width: 44, height: 44, borderRadius: 99, backgroundColor: colors.peche, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.display, fontSize: 17, color: colors.brun },
  body: { fontFamily: fonts.textSemi, fontSize: 13, lineHeight: 19, color: colors.brunDoux },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
