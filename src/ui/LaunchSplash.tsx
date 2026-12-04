import { useEffect, useState } from 'react';
import { Animated, Image, StyleSheet } from 'react-native';
import { DUR, EASE_IN, native, useReducedMotion } from './motion';

const ICON = require('../../assets/images/splash-icon.png');

/**
 * Relais du splash natif : même fond, même logo au même endroit (app.json, imageWidth 200),
 * puis le logo bat une fois comme un cœur et tout s'efface sur l'app déjà prête.
 * Ne bloque jamais le doigt et dure moins d'une seconde.
 */
export function LaunchSplash() {
  const [gone, setGone] = useState(false);
  const still = useReducedMotion();
  const [beat] = useState(() => new Animated.Value(0));
  const [fade] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const out = Animated.timing(fade, { toValue: 0, duration: still ? DUR.fast : DUR.base, easing: EASE_IN, useNativeDriver: native });
    const a = still
      ? out
      : Animated.sequence([
          Animated.timing(beat, { toValue: 1, duration: 160, useNativeDriver: native }),
          Animated.spring(beat, { toValue: 2, useNativeDriver: native, speed: 14, bounciness: 10 }),
          Animated.parallel([Animated.timing(beat, { toValue: 3, duration: DUR.base, easing: EASE_IN, useNativeDriver: native }), out]),
        ]);
    a.start(() => setGone(true));
    // Filet de sécurité : quoi qu'il arrive à l'animation, le relais disparaît.
    const safety = setTimeout(() => setGone(true), 2000);
    return () => {
      a.stop();
      clearTimeout(safety);
    };
  }, [beat, fade, still]);
  if (gone) return null;
  // 0 → 1 : petite inspiration ; 1 → 2 : battement ; 2 → 3 : le logo s'envole en grandissant.
  const scale = beat.interpolate({ inputRange: [0, 1, 2, 3], outputRange: [1, 0.92, 1.06, 1.6] });
  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, styles.root, { opacity: fade }]}>
      <Animated.View style={{ transform: [{ scale }] }}>
        <Image source={ICON} style={styles.icon} resizeMode="contain" />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: '#FCF9F3', alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
  icon: { width: 200, height: 200 },
});
