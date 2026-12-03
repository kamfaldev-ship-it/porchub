import { router } from 'expo-router';
import { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { back } from '@/nav';
import { BackButton, Screen } from './Onboarding';
import { colors, fonts } from './theme';

/** Page de texte simple : titre puis paragraphes. */
export function TextPage({ title, sections, footer, children }: { title: string; sections: { heading: string; body: string }[]; footer?: string; children?: ReactNode }) {
  return (
    <Screen>
      <BackButton onPress={() => (router.canGoBack() ? router.back() : back('/profil'))} />
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      <View style={{ gap: 12 }}>
        {sections.map((s) => (
          <View key={s.heading} style={styles.card}>
            <Text style={styles.heading}>{s.heading}</Text>
            <Text style={styles.body}>{s.body}</Text>
          </View>
        ))}
        {children}
        {footer && <Text style={styles.footer}>{footer}</Text>}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.display, fontSize: 30, color: colors.brun, marginTop: 16, marginBottom: 16 },
  card: { backgroundColor: colors.blanc, borderRadius: 24, padding: 16, gap: 6 },
  heading: { fontFamily: fonts.display, fontSize: 18, color: colors.brun },
  body: { fontFamily: fonts.text, fontSize: 15, lineHeight: 22, color: colors.brunDoux },
  footer: { fontFamily: fonts.textSemi, fontSize: 13, color: colors.taupe, textAlign: 'center', marginBottom: 24 },
});
