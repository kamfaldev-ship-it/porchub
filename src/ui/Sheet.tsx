import { ReactNode, useEffect, useState } from 'react';
import { Animated, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DUR, EASE_IN, native, useReducedMotion } from './motion';

/** Feuille qui monte du bas. Se ferme en touchant le voile ou avec le bouton retour d'Android. */
export function Sheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: ReactNode }) {
  if (!visible) return null;
  return <SheetBody onClose={onClose}>{children}</SheetBody>;
}

function SheetBody({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    // Le voile se fonce pendant que la feuille monte avec un léger ressort.
    const a = still
      ? Animated.timing(t, { toValue: 1, duration: DUR.fast, useNativeDriver: native })
      : Animated.spring(t, { toValue: 1, useNativeDriver: native, damping: 22, stiffness: 220, mass: 0.9 });
    a.start();
    return () => a.stop();
  }, [t, still]);
  // Fermeture à la main : la feuille redescend, plus vite qu'elle n'est montée, puis l'écran la retire.
  const close = () => Animated.timing(t, { toValue: 0, duration: DUR.fast, easing: EASE_IN, useNativeDriver: native }).start(() => onClose());
  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [still ? 0 : 420, 0] });
  const veil = t.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });
  return (
    <Modal transparent visible animationType="none" onRequestClose={close} statusBarTranslucent>
      {/* La feuille remonte au-dessus du clavier quand elle contient un champ. */}
      <KeyboardAvoidingView behavior="padding" style={styles.root}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.veilColor, { opacity: veil }]} />
        <Pressable accessibilityRole="button" accessibilityLabel="Fermer en touchant la carte" onPress={close} style={styles.veil} />
        <Animated.View style={[styles.sheet, { transform: [{ translateY }] }]}>
          <View style={styles.handle} />
          <ScrollView bounces={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12, paddingHorizontal: 18, paddingBottom: Math.max(insets.bottom, 20) }}>
            {children}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  veil: { flex: 1, minHeight: 64 },
  veilColor: { backgroundColor: 'rgba(58,26,20,0.4)' },
  sheet: { maxHeight: '88%', marginTop: -28, backgroundColor: '#FBF7EF', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 10, width: '100%', maxWidth: 430, alignSelf: 'center' },
  handle: { width: 44, height: 5, borderRadius: 99, backgroundColor: '#D8CBB6', alignSelf: 'center', marginBottom: 12 },
});
