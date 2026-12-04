import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { openTab } from '@/nav';
import { Mascot } from './Mascot';
import { Float, native, useReducedMotion } from './motion';
import { Tab, Tabbar } from './Tabbar';
import { colors, fonts } from './theme';

/** 24 · Chargement : squelettes parcourus par un reflet, mascotte qui flotte. */
export function Loading({ tab = 'Liste' }: { tab?: Tab }) {
  // Un reflet traverse les squelettes de gauche à droite (au lieu d'un clignotement).
  const [sweep] = useState(() => new Animated.Value(0));
  const still = useReducedMotion();
  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(Animated.timing(sweep, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.quad), useNativeDriver: native }));
    loop.start();
    return () => loop.stop();
  }, [sweep, still]);
  const translateX = sweep.interpolate({ inputRange: [0, 1], outputRange: [-160, 420] });

  const bone = (style: ViewStyle) => (
    <View style={[styles.bone, style]}>
      {!still && <Animated.View style={[styles.shine, { transform: [{ translateX }, { skewX: '-18deg' }] }]} />}
    </View>
  );
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.root}>
      <View style={styles.header}>
        <View style={styles.title}>
          <Float amplitude={4}>
            <Mascot mood="content" size={64} />
          </Float>
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={styles.heading}>Ça chauffe…</Text>
            <Text style={styles.sub}>On cherche les spots autour de toi.</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[96, 76, 88].map((width) => <View key={width}>{bone({ width, height: 44 })}</View>)}
        </View>
      </View>
      <View style={styles.list}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={styles.card}>
            {bone({ width: 92, height: 92, borderRadius: 18 })}
            <View style={{ flex: 1, gap: 10, paddingTop: 6 }}>
              {bone({ height: 18, width: '70%' })}
              {bone({ height: 14, width: '50%', backgroundColor: '#F4EDE0' })}
              {bone({ height: 22, width: '30%', backgroundColor: '#F4EDE0' })}
            </View>
          </View>
        ))}
      </View>
      <Tabbar active={tab} onPress={(next) => openTab(next, tab)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.creme },
  header: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, gap: 14 },
  title: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heading: { fontFamily: fonts.display, fontSize: 22, color: colors.brun },
  sub: { fontFamily: fonts.textSemi, fontSize: 14, color: colors.taupe },
  bone: { borderRadius: 99, backgroundColor: '#EFE5D3', overflow: 'hidden' },
  shine: { position: 'absolute', top: -10, bottom: -10, width: 70, backgroundColor: 'rgba(255,255,255,0.55)' },
  list: { flex: 1, overflow: 'hidden', paddingHorizontal: 16, paddingTop: 8, gap: 12 },
  card: { flexDirection: 'row', gap: 12, backgroundColor: colors.blanc, borderRadius: 24, padding: 10 },
});
