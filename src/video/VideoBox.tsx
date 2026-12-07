/** Lecteur vidéo, pour la fiche client et les écrans vendeur. */
import { useEventListener } from 'expo';
import { useVideoPlayer, VideoPlayer, VideoView } from 'expo-video';
import { useEffect } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

type Props = {
  uri: string;
  label: string;
  autoplay?: boolean;
  style?: StyleProp<ViewStyle>;
  contain?: boolean;
  /** Durée en secondes, dès que le lecteur la connaît. */
  onDuration?: (seconds: number) => void;
};

export function VideoBox({ uri, label, autoplay = false, style, contain, onDuration }: Props) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    // Sans le son tant que la personne n'a rien demandé.
    p.muted = autoplay;
  });
  // Lancée une fois la vue en place : avant, la version web ignore la demande.
  useEffect(() => {
    if (autoplay) player.play();
  }, [player, autoplay]);
  useEventListener(player, 'sourceLoad', ({ duration }) => {
    if (Number.isFinite(duration) && duration > 0) onDuration?.(duration);
  });
  return (
    <View accessibilityLabel={label} testID="video" style={[styles.box, style]}>
      <VideoView player={player} style={styles.fill} contentFit={contain ? 'contain' : 'cover'} nativeControls />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden', backgroundColor: '#2A120D' },
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
});

/** Avance d'un souffle depuis le début (hors du composant : le lecteur est un objet natif, pas un état React). */
const showFirstFrame = (p: VideoPlayer) => {
  if (p.currentTime < 0.05) p.currentTime = 0.1;
};

/** Première image d'une vidéo, sans son ni commandes ni lecture : pour les vignettes. */
export function VideoStill({ uri, style }: { uri: string; style?: StyleProp<ViewStyle> }) {
  const player = useVideoPlayer(uri, (p) => {
    p.muted = true;
    p.loop = false;
  });
  // Un instant après le début : certains navigateurs n'affichent rien tant qu'on n'a pas avancé un peu.
  useEventListener(player, 'statusChange', ({ status }) => {
    if (status === 'readyToPlay') showFirstFrame(player);
  });
  return (
    <View pointerEvents="none" style={[styles.box, style]}>
      <VideoView player={player} style={styles.fill} contentFit="cover" nativeControls={false} />
    </View>
  );
}
