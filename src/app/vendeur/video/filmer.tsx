import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { setPendingVideo } from '@/data/pendingVideo';
import { durationLabel, MAX_BYTES, MAX_SECONDS, MIN_SECONDS, mimeOf, Quality, QUALITIES } from '@/data/videos';
import { Btn } from '@/ui/Btn';
import { Icon } from '@/ui/Icon';
import { Mascot } from '@/ui/Mascot';
import { colors, fonts } from '@/ui/theme';
import { VideoGate } from '@/ui/VideoGate';
import { vendorBack } from '@/ui/VendorPage';
import { pickVideo } from '@/video/pick';

const TIPS = ['Montre ton plat de près', 'Montre tes prix', 'Montre l’ambiance', 'Montre ton enseigne'];

export default function FilmerVideo() {
  return (
    <VideoGate>
      <Filmer />
    </VideoGate>
  );
}

/** Vendeur 10 · Enregistrement */
function Filmer() {
  const { qualite } = useLocalSearchParams<{ qualite?: string }>();
  const quality: Quality = qualite === 'standard' ? 'standard' : 'econome';
  const insets = useSafeAreaInsets();
  const camera = useRef<CameraView>(null);
  const [cameraAccess, askCamera] = useCameraPermissions();
  const [micAccess, askMic] = useMicrophonePermissions();
  const [facing, setFacing] = useState<'back' | 'front'>('back');
  const [ready, setReady] = useState(false);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(0);
  const busy = useRef(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    const lens = camera;
    return () => {
      alive.current = false;
      lens.current?.stopRecording();
    };
  }, []);
  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => setSeconds((Date.now() - started.current) / 1000), 250);
    return () => clearInterval(timer);
  }, [recording]);

  const close = () => vendorBack('/vendeur/video/guide');
  const importVideo = async () => {
    try {
      const video = await pickVideo();
      if (!video) return;
      setPendingVideo(video);
      router.replace('/vendeur/video/verifier');
    } catch {
      setError('Impossible d’ouvrir tes vidéos.');
    }
  };

  const granted = !!cameraAccess?.granted && !!micAccess?.granted;
  if (Platform.OS === 'web' || !granted) {
    const loading = Platform.OS !== 'web' && (!cameraAccess || !micAccess);
    const blocked = cameraAccess?.canAskAgain === false || micAccess?.canAskAgain === false;
    return (
      <View style={[styles.ask, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
        {!loading && (
          <>
            <Mascot mood="clin" size={110} />
            <Text accessibilityRole="header" style={styles.askTitle}>{Platform.OS === 'web' ? 'Filmer n’est possible que sur téléphone' : 'Caméra et micro'}</Text>
            {Platform.OS !== 'web' && (
              <>
                <Text style={styles.askText}>{blocked ? 'L’autorisation a été refusée. Tu peux l’activer dans les réglages du téléphone.' : 'Pour filmer ton spot, PorcHub a besoin de la caméra et du micro.'}</Text>
                <Btn
                  label={blocked ? 'Ouvrir les réglages' : 'Autoriser'}
                  block
                  onPress={() => {
                    if (blocked) void Linking.openSettings();
                    else void askCamera().then(() => askMic());
                  }}
                />
              </>
            )}
            {error && <Text accessibilityRole="alert" style={styles.askText}>{error}</Text>}
            <Btn label="Importer une vidéo" icon="upload" kind="outline" block onPress={() => { void importVideo(); }} />
            <Btn label="Retour" kind="ghost" onPress={close} />
          </>
        )}
      </View>
    );
  }

  const record = async () => {
    if (recording) return camera.current?.stopRecording();
    if (!ready || busy.current) return;
    busy.current = true;
    setError(null);
    setSeconds(0);
    started.current = Date.now();
    setRecording(true);
    try {
      const result = await camera.current?.recordAsync({ maxDuration: MAX_SECONDS, maxFileSize: MAX_BYTES, ...(Platform.OS === 'ios' ? { codec: 'avc1' as const } : {}) });
      if (!alive.current) return;
      const length = Math.min(MAX_SECONDS, Math.round((Date.now() - started.current) / 1000));
      if (!result?.uri) setError('La vidéo n’a pas été enregistrée. Réessaie.');
      else if (length < MIN_SECONDS) setError(`Trop court : filme au moins ${MIN_SECONDS} secondes.`);
      else {
        setPendingVideo({ uri: result.uri, mime: mimeOf(result.uri), seconds: length, size: null, source: 'camera' });
        router.replace('/vendeur/video/verifier');
      }
    } catch {
      if (alive.current) setError('La caméra n’a pas pu enregistrer. Réessaie ou importe une vidéo.');
    } finally {
      busy.current = false;
      if (alive.current) setRecording(false);
    }
  };

  return (
    <View style={styles.root}>
      <CameraView ref={camera} style={StyleSheet.absoluteFill} mode="video" facing={facing} videoQuality={Platform.OS === 'android' ? '480p' : '720p'} videoBitrate={QUALITIES[quality].bitrate} onCameraReady={() => setReady(true)} />
      {/* Grille de cadrage : elle ne doit pas capter les touchers. */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {[1, 2].map((i) => (
          <View key={`v${i}`} style={[styles.lineV, { left: `${(i * 100) / 3}%` }]} />
        ))}
        {[1, 2].map((i) => (
          <View key={`h${i}`} style={[styles.lineH, { top: `${(i * 100) / 3}%` }]} />
        ))}
      </View>
      <View style={[styles.top, { top: insets.top + 12 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Fermer la caméra" onPress={close} style={styles.round}>
          <Icon name="x" />
        </Pressable>
        <View style={[styles.timer, recording && { backgroundColor: colors.rouge }]}>
          <Text style={styles.timerText}>{durationLabel(seconds)} / {durationLabel(MAX_SECONDS)}</Text>
        </View>
        <View style={{ width: 48 }} />
      </View>
      <View style={[styles.tip, { top: insets.top + 74 }]}>
        <Icon name="camera" size={18} />
        <Text style={styles.tipText}>{TIPS[Math.min(TIPS.length - 1, Math.floor(seconds / 7))]}</Text>
      </View>
      <View style={[styles.bottom, { bottom: insets.bottom + 20 }]}>
        {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        <View style={styles.controls}>
          <Pressable accessibilityRole="button" accessibilityLabel="Importer une vidéo" disabled={recording} onPress={() => { void importVideo(); }} style={[styles.side, recording && { opacity: 0.3 }]}>
            <Icon name="upload" />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={recording ? 'Arrêter' : 'Commencer à filmer'} disabled={!ready} onPress={() => { void record(); }} style={[styles.shutter, !ready && { opacity: 0.4 }]}>
            <View style={recording ? styles.stop : styles.go} />
          </Pressable>
          {/* Changer de caméra pendant l'enregistrement l'arrêterait. */}
          <Pressable accessibilityRole="button" accessibilityLabel="Changer de caméra" disabled={recording} onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))} style={[styles.side, recording && { opacity: 0.3 }]}>
            <Icon name="flip" />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const glass = 'rgba(251,247,239,0.9)';
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#2A120D' },
  ask: { flex: 1, backgroundColor: colors.creme, alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 24, width: '100%', maxWidth: 430, alignSelf: 'center' },
  askTitle: { fontFamily: fonts.display, fontSize: 26, color: colors.brun, textAlign: 'center' },
  askText: { fontFamily: fonts.textSemi, fontSize: 16, lineHeight: 23, color: colors.brunDoux, textAlign: 'center' },
  lineV: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(255,255,255,0.3)' },
  lineH: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.3)' },
  top: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  round: { width: 48, height: 48, borderRadius: 99, backgroundColor: glass, alignItems: 'center', justifyContent: 'center' },
  timer: { backgroundColor: colors.brun, borderRadius: 99, paddingVertical: 6, paddingHorizontal: 14 },
  timerText: { fontFamily: fonts.textBold, fontSize: 15, color: colors.blanc },
  tip: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: glass, borderRadius: 16, padding: 12 },
  tipText: { flex: 1, fontFamily: fonts.textBold, fontSize: 14, color: colors.brun },
  bottom: { position: 'absolute', left: 16, right: 16, gap: 12 },
  error: { fontFamily: fonts.textBold, fontSize: 14, color: colors.brun, backgroundColor: glass, borderRadius: 14, padding: 10, textAlign: 'center' },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  side: { width: 52, height: 52, borderRadius: 18, backgroundColor: glass, alignItems: 'center', justifyContent: 'center' },
  shutter: { width: 80, height: 80, borderRadius: 99, borderWidth: 5, borderColor: colors.blanc, alignItems: 'center', justifyContent: 'center' },
  go: { width: 60, height: 60, borderRadius: 99, backgroundColor: colors.rouge },
  stop: { width: 34, height: 34, borderRadius: 8, backgroundColor: colors.rouge },
});
