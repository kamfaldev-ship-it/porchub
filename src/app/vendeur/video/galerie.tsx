import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { server } from '@/data/server';
import { activeVideos, durationLabel, MAX_VIDEOS, move, STATUS_LABELS, VendorVideo } from '@/data/videos';
import { useVideos } from '@/state/useVideos';
import { Btn } from '@/ui/Btn';
import { Icon } from '@/ui/Icon';
import { Sheet } from '@/ui/Sheet';
import { SheetHead, sheetText } from '@/ui/SheetHead';
import { colors, fonts } from '@/ui/theme';
import { VideoGate } from '@/ui/VideoGate';
import { cardShadow, Empty, pageText, VendorPage, vendorBack } from '@/ui/VendorPage';
import { VideoBox } from '@/video/VideoBox';

export default function GalerieVideos() {
  return (
    <VideoGate>
      <Galerie />
    </VideoGate>
  );
}

const TONES = {
  approved: { bg: '#E2F3E8', fg: '#1F6E3F' },
  pending: { bg: colors.brun, fg: colors.creme },
  refused: { bg: '#FADDD6', fg: colors.rougeFonce },
};

/** Vendeur 17 · Mes vidéos */
function Galerie() {
  const { videos, loading, reload, setVideos } = useVideos();
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [watching, setWatching] = useState<{ video: VendorVideo; url: string } | null>(null);
  const [removing, setRemoving] = useState<VendorVideo | null>(null);
  const sending = useRef(false);

  const run = async (work: () => Promise<{ ok: true } | { ok: false; message: string }>, done: () => void) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    const result = await work();
    sending.current = false;
    setBusy(false);
    if (result.ok) done();
    else setError(result.message);
  };
  const shift = (from: number, to: number) => {
    if (!videos) return;
    setVideos(move(videos, from, to));
    setDirty(true);
  };
  const watch = async (video: VendorVideo) => {
    setError(null);
    const url = await server().videoUrl(video.path);
    if (url) setWatching({ video, url });
    else setError('Impossible de lire cette vidéo pour le moment.');
  };
  const full = !!videos && activeVideos(videos) >= MAX_VIDEOS;
  const first = videos?.find((v) => v.status === 'approved')?.id;

  return (
    <VendorPage
      title="Mes vidéos"
      subtitle="La première publiée est la vidéo principale"
      onBack={() => vendorBack('/vendeur/mon-spot')}
      footer={
        dirty && videos ? (
          <>
            {error && <Text accessibilityRole="alert" style={pageText.error}>{error}</Text>}
            <Btn label={busy ? 'Envoi…' : 'Enregistrer l’ordre'} block disabled={busy} onPress={() => { void run(() => server().orderVideos(videos.map((v) => v.id)), () => { setDirty(false); reload(); }); }} />
          </>
        ) : undefined
      }>
      {!videos ? (
        loading ? (
          <Empty mood="content" title="Un instant…" text="On cherche tes vidéos." />
        ) : (
          <>
            <Empty mood="triste" title="Impossible de charger" text="Vérifie ta connexion. Si le problème reste, les vidéos ne sont peut-être pas encore activées sur le serveur." />
            <Btn label="Réessayer" block onPress={reload} />
          </>
        )
      ) : (
        <>
          {videos.length === 0 && <Empty mood="fourchette" title="Pas encore de vidéo" text="Une courte vidéo donne envie de venir." />}
          {!dirty && error && <Text accessibilityRole="alert" style={pageText.error}>{error}</Text>}
          {videos.map((v, i) => (
            <View key={v.id} style={styles.card}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Regarder la vidéo ${i + 1}`} onPress={() => { void watch(v); }} style={styles.thumb}>
                <Icon name="play" size={22} color={colors.creme} filled />
                <Text style={styles.time}>{durationLabel(v.duration)}</Text>
              </Pressable>
              <View style={{ flex: 1, gap: 4 }}>
                <Text numberOfLines={2} style={styles.caption}>{v.caption || `Vidéo ${i + 1}`}</Text>
                <View style={styles.badges}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`${STATUS_LABELS[v.status]}, détails de la vidéo ${i + 1}`} onPress={() => router.push({ pathname: '/vendeur/video/statut', params: { id: v.id } })} style={styles.badgeTouch}>
                    <Text style={[styles.badge, { backgroundColor: TONES[v.status].bg, color: TONES[v.status].fg }]}>{STATUS_LABELS[v.status]}</Text>
                  </Pressable>
                  {v.id === first && <Text style={[styles.badge, { backgroundColor: colors.orange, color: colors.brun }]}>Vidéo principale</Text>}
                </View>
                <View style={styles.actions}>
                  <Arrow label={`Monter la vidéo ${i + 1}`} up disabled={i === 0 || busy} onPress={() => shift(i, i - 1)} />
                  <Arrow label={`Descendre la vidéo ${i + 1}`} disabled={i === videos.length - 1 || busy} onPress={() => shift(i, i + 1)} />
                  <Pressable accessibilityRole="button" accessibilityLabel={`Retirer la vidéo ${i + 1}`} disabled={busy} onPress={() => setRemoving(v)} style={styles.remove}>
                    <Text style={styles.removeText}>Retirer</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ))}
          <Btn label="Ajouter une vidéo" icon="plus" kind="outline" block disabled={full || dirty} onPress={() => router.push('/vendeur/video/guide')} />
          <Text style={pageText.help}>{full ? `${MAX_VIDEOS} vidéos au maximum : retires-en une pour en ajouter.` : 'Les vidéos de 15 à 30 secondes marchent le mieux.'}</Text>
        </>
      )}

      {watching && (
        <Sheet visible onClose={() => setWatching(null)}>
          <SheetHead title={watching.video.caption || 'Ta vidéo'} onClose={() => setWatching(null)} />
          <VideoBox uri={watching.url} label="Lecture de ta vidéo" autoplay contain style={styles.player} />
        </Sheet>
      )}
      {removing && (
        <Sheet visible onClose={() => setRemoving(null)}>
          <SheetHead title="Retirer cette vidéo ?" onClose={() => setRemoving(null)} />
          <Text style={sheetText.body}>Elle disparaît de ta fiche et ne peut pas être récupérée.</Text>
          <Btn
            label="Oui, la retirer"
            kind="danger"
            block
            onPress={() => {
              const gone = removing;
              setRemoving(null);
              void run(() => server().deleteVideo(gone.id), () => { setDirty(false); reload(); });
            }}
          />
          <Btn label="Annuler" kind="ghost" block onPress={() => setRemoving(null)} />
        </Sheet>
      )}
    </VendorPage>
  );
}

function Arrow({ label, up, disabled, onPress }: { label: string; up?: boolean; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[styles.arrow, disabled && { opacity: 0.35 }]}>
      <View style={{ transform: [{ rotate: up ? '90deg' : '-90deg' }] }}>
        <Icon name="chev-l" size={20} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', gap: 12, backgroundColor: colors.blanc, borderRadius: 22, padding: 12, boxShadow: cardShadow },
  thumb: { width: 84, minHeight: 120, borderRadius: 16, backgroundColor: '#3A1A14', alignItems: 'center', justifyContent: 'center', gap: 6 },
  time: { fontFamily: fonts.textBold, fontSize: 12, color: colors.creme },
  caption: { fontFamily: fonts.textBold, fontSize: 15, color: colors.brun },
  badges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  badgeTouch: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  badge: { fontFamily: fonts.textBold, fontSize: 12, borderRadius: 99, paddingVertical: 4, paddingHorizontal: 10, overflow: 'hidden' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  arrow: { width: 44, height: 44, borderRadius: 99, borderWidth: 2, borderColor: colors.sable, alignItems: 'center', justifyContent: 'center' },
  remove: { minHeight: 44, minWidth: 64, alignItems: 'center', justifyContent: 'center', marginLeft: 'auto' },
  removeText: { fontFamily: fonts.textBold, fontSize: 14, color: colors.rougeFonce },
  player: { height: 440, borderRadius: 20 },
});
