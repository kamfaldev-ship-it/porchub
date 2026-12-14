import { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon } from './Icon';
import { colors, fonts } from './theme';

/** Cadre commun aux écrans d'accueil : contenu défilant sur les petits téléphones. */
export function Screen({ children, background = colors.creme }: { children: ReactNode; background?: string }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: background }}>
      <ScrollView contentContainerStyle={styles.content} bounces={false}>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function BackButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Retour" onPress={onPress} style={styles.back}>
      <Icon name="chev-l" />
    </Pressable>
  );
}

export function Dots({ index }: { index: 0 | 1 | 2 | 3 }) {
  return (
    <View style={styles.dots} accessible accessibilityLabel={`Étape ${index + 1} sur 4`}>
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={[styles.dot, i === index && styles.dotOn]} />
      ))}
    </View>
  );
}

export const text = StyleSheet.create({
  title: { fontFamily: fonts.display, fontSize: 34, lineHeight: 38, color: colors.brun, marginBottom: 12 },
  body: { fontFamily: fonts.text, fontSize: 17, lineHeight: 26, color: colors.brunDoux, marginBottom: 24 },
});

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 12, paddingBottom: 24, width: '100%', maxWidth: 430, alignSelf: 'center' },
  back: { width: 44, height: 44, borderRadius: 99, backgroundColor: colors.blanc, alignItems: 'center', justifyContent: 'center', boxShadow: '0px 4px 12px rgba(58,26,20,0.12)' },
  dots: { flexDirection: 'row', gap: 8, marginBottom: 24 },
  dot: { width: 8, height: 8, borderRadius: 99, backgroundColor: colors.sable },
  dotOn: { width: 28, backgroundColor: colors.orange },
});
