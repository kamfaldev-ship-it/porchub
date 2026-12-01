import { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Feuille qui monte du bas. Se ferme en touchant le voile ou avec le bouton retour d'Android. */
export function Sheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  if (!visible) return null;
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      {/* La feuille remonte au-dessus du clavier quand elle contient un champ. */}
      <KeyboardAvoidingView behavior="padding" style={styles.root}>
        <Pressable accessibilityRole="button" accessibilityLabel="Fermer en touchant la carte" onPress={onClose} style={styles.veil} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <ScrollView bounces={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12, paddingHorizontal: 18, paddingBottom: Math.max(insets.bottom, 20) }}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  veil: { flex: 1, minHeight: 64, backgroundColor: 'rgba(58,26,20,0.4)' },
  sheet: { maxHeight: '88%', marginTop: -28, backgroundColor: '#FBF7EF', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 10, width: '100%', maxWidth: 430, alignSelf: 'center' },
  handle: { width: 44, height: 5, borderRadius: 99, backgroundColor: '#D8CBB6', alignSelf: 'center', marginBottom: 12 },
});
