import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { VendorVideo } from '@/data/videos';
import { useVideos } from '@/state/useVideos';
import { Btn } from '@/ui/Btn';
import { Icon } from '@/ui/Icon';
import { Mascot, Mood } from '@/ui/Mascot';
import { colors, fonts } from '@/ui/theme';
import { VideoGate } from '@/ui/VideoGate';
import { Note, vendorText } from '@/ui/VendorStep';
import { cardShadow, pageText, VendorPage, vendorBack } from '@/ui/VendorPage';

export default function StatutVideo() {
  return (
    <VideoGate>
      <Statut />
    </VideoGate>
  );
}

const STEPS = ['Envoyée', 'Vérification en cours', 'Publiée'];

/** Vendeur 31 et 32 · Vidéo en validation, publiée ou refusée */
function Statut() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { videos, loading, reload } = useVideos();
  const video: VendorVideo | undefined = videos?.find((v) => v.id === id);
  const toGallery = () => router.dismissTo('/vendeur/video/galerie');
  const back = () => vendorBack('/vendeur/video/galerie');

  if (!video)
    return (
      <VendorPage title="Ma vidéo" onBack={back} footer={<Btn label="Voir ma galerie" kind="outline" block onPress={toGallery} />}>
        <Big mood={loading ? 'content' : 'triste'} title={loading ? 'Un instant…' : videos ? 'Vidéo introuvable' : 'Impossible de charger'} />
        {!loading && !videos && <Btn label="Réessayer" block onPress={reload} />}
      </VendorPage>
    );

  if (video.status === 'refused')
    return (
      <VendorPage
        title="Ma vidéo"
        onBack={back}
        footer={
          <>
            <Btn label="Refaire une vidéo" icon="video" block onPress={() => router.push('/vendeur/video/guide')} />
            <Btn label="Voir ma galerie" kind="outline" block onPress={toGallery} />
          </>
        }>
        <Big mood="triste" title="Cette vidéo n’est pas passée." />
        <View style={styles.refusal}>
          <Text style={styles.reason}>{video.refusal ? `Raison : ${video.refusal}` : 'Aucune raison n’a été précisée.'}</Text>
          <Text style={pageText.help}>Conseil : filme près d’une fenêtre, d’une lampe ou en plein jour, et montre bien le plat.</Text>
        </View>
        <Note icon="info">Tes autres vidéos publiées restent visibles. Pour contester ce refus, contacte le support depuis « Aide ».</Note>
      </VendorPage>
    );

  const done = video.status === 'approved' ? 3 : 1;
  return (
    <VendorPage
      title="Ma vidéo"
      onBack={back}
      footer={
        <>
          <Btn label="Voir ma galerie" kind="outline" block onPress={toGallery} />
          <Pressable accessibilityRole="button" accessibilityLabel="Retour à mon spot" onPress={() => router.dismissTo('/vendeur/mon-spot')} style={styles.link}>
            <Text style={vendorText.link}>Retour à mon spot</Text>
          </Pressable>
        </>
      }>
      <Big mood={done === 3 ? 'content' : 'fourchette'} title={done === 3 ? 'Ta vidéo est publiée !' : 'On regarde ta vidéo.'} />
      <Text style={[pageText.body, { textAlign: 'center' }]}>
        {done === 3 ? 'Les clients la voient sur ta fiche, dès que ton spot est en ligne.' : 'Les clients ne la voient pas encore. Reviens ici pour connaître la réponse.'}
      </Text>
      <View style={styles.card}>
        {STEPS.map((step, i) => (
          <View key={step} accessible accessibilityLabel={`${step} : ${i < done ? 'fait' : i === done ? 'en cours' : 'à venir'}`} style={[styles.step, i > 0 && styles.line]}>
            <View style={[styles.number, i < done && { backgroundColor: '#E2F3E8' }, i === done && { backgroundColor: colors.orange }]}>
              {i < done ? <Icon name="check" size={16} color="#1F6E3F" /> : <Text style={styles.numberText}>{i + 1}</Text>}
            </View>
            <Text style={[styles.stepText, i > done && { color: colors.taupe }]}>{step}</Text>
          </View>
        ))}
      </View>
      {done < 3 && <Btn label={loading ? 'Vérification…' : 'Actualiser'} kind="ghost" disabled={loading} onPress={reload} />}
    </VendorPage>
  );
}

const Big = ({ mood, title }: { mood: Mood; title: string }) => (
  <View style={{ alignItems: 'center', gap: 10 }}>
    <Mascot mood={mood} size={110} />
    <Text accessibilityRole="header" style={styles.title}>{title}</Text>
  </View>
);

const styles = StyleSheet.create({
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32, color: colors.brun, textAlign: 'center' },
  card: { backgroundColor: colors.blanc, borderRadius: 24, paddingHorizontal: 16, paddingVertical: 4, boxShadow: cardShadow },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  line: { borderTopWidth: 1, borderTopColor: '#F4EDE0' },
  number: { width: 30, height: 30, borderRadius: 99, backgroundColor: '#F4EDE0', alignItems: 'center', justifyContent: 'center' },
  numberText: { fontFamily: fonts.textBold, fontSize: 13, color: colors.brun },
  stepText: { fontFamily: fonts.textBold, fontSize: 15, color: colors.brun },
  refusal: { backgroundColor: colors.blanc, borderRadius: 24, borderWidth: 2, borderColor: colors.rouge, padding: 16, gap: 6 },
  reason: { fontFamily: fonts.textBold, fontSize: 15, lineHeight: 22, color: colors.brun },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
