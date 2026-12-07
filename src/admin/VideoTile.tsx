/** Vignette de vidéo : ouvre la lecture (adresse temporaire, réservée à l'équipe). */
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { VideoBox, VideoStill } from '@/video/VideoBox';
import { Icon } from '@/ui/Icon';
import { colors, fonts } from '@/ui/theme';
import { useAdmin } from './session';
import { A, IconButton } from './ui';

export function useVideoUrl() {
  const { api } = useAdmin();
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const open = async (path: string) => {
    setError(false);
    const found = await api.videoUrl(path).catch(() => undefined);
    if (found) setUrl(found);
    else setError(true);
  };
  return { url, error, open, close: () => setUrl(null) };
}

export function VideoTile({ path, label, width = 90, height = 120 }: { path: string; label: string; width?: number; height?: number }) {
  const video = useVideoUrl();
  // L'adresse est demandée dès l'affichage : la vignette montre la vraie première image.
  const still = useSignedUrl(path);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`Regarder ${label}`} onPress={() => video.open(path)} style={[styles.tile, { width, height }]}>
        {still ? <VideoStill uri={still} style={StyleSheet.absoluteFill} /> : null}
        <View style={styles.play}>
          <Icon name="play" size={16} color={colors.creme} filled />
        </View>
        {(video.error || still === null) && <Text style={styles.error}>Vidéo introuvable</Text>}
      </Pressable>
      <VideoModal url={video.url} label={label} onClose={video.close} />
    </>
  );
}

export function VideoModal({ url, label, onClose }: { url: string | null; label: string; onClose: () => void }) {
  return (
    <Modal transparent visible={!!url} animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable accessibilityLabel="Fermer" style={StyleSheet.absoluteFill} onPress={onClose} />
        {url && <VideoBox uri={url} label={label} autoplay contain style={styles.player} />}
        <View style={styles.close}>
          <IconButton icon="x" label="Fermer la vidéo" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  tile: { borderRadius: 14, backgroundColor: A.soft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundImage: 'repeating-linear-gradient(135deg, #F4EDE0 0 14px, #EFE5D3 14px 28px)' } as object,
  play: { width: 36, height: 36, borderRadius: 99, backgroundColor: colors.brun, alignItems: 'center', justifyContent: 'center' },
  error: { position: 'absolute', bottom: 6, fontFamily: fonts.textBold, fontSize: 11, color: colors.rougeFonce },
  backdrop: { flex: 1, backgroundColor: 'rgba(30,12,8,0.8)', alignItems: 'center', justifyContent: 'center' },
  player: { width: 405, height: 720, maxHeight: '90%', borderRadius: 20 },
  close: { position: 'absolute', top: 24, right: 24 },
});

/** Adresse de lecture d'un fichier : `undefined` pendant le chargement, `null` s'il est introuvable. */
export function useSignedUrl(path: string) {
  const { api } = useAdmin();
  const [got, setGot] = useState<{ path: string; url: string | null } | null>(null);
  useEffect(() => {
    let alive = true;
    api.videoUrl(path).then(
      (url) => alive && setGot({ path, url: url ?? null }),
      () => alive && setGot({ path, url: null }),
    );
    return () => {
      alive = false;
    };
  }, [api, path]);
  return got?.path === path ? got.url : undefined;
}
