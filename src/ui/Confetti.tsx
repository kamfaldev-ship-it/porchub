import { useEffect, useState } from 'react';
import { Animated, StyleSheet, useWindowDimensions, View } from 'react-native';
import { EASE_IN, EASE_OUT, native, useReducedMotion } from './motion';
import { colors } from './theme';

const COLORS = [colors.orange, colors.orangeClair, colors.peche, colors.lagune, colors.rouge, colors.sable];
/** Positions fixes (de 0 à 1 en largeur), pour que chaque lancer ait le même dessin et que le rendu reste pur. */
const PIECES = Array.from({ length: 22 }, (_, i) => ({
  x: ((i * 37) % 100) / 100,
  drift: (((i * 53) % 21) - 10) * 5,
  turn: 240 + ((i * 29) % 4) * 120,
  delay: (i % 7) * 60,
  fall: 0.55 + ((i * 17) % 40) / 100,
  size: 7 + (i % 3) * 3,
  color: COLORS[i % COLORS.length],
}));

/** Petite pluie de confettis, une seule fois, quand quelque chose réussit. Rien si les animations sont réduites. */
export function Confetti() {
  const { height } = useWindowDimensions();
  const still = useReducedMotion();
  const [values] = useState(() => PIECES.map(() => new Animated.Value(0)));
  useEffect(() => {
    if (still) return;
    const run = Animated.parallel(
      values.map((v, i) => Animated.timing(v, { toValue: 1, duration: 1700, delay: PIECES[i].delay, easing: EASE_IN, useNativeDriver: native })),
    );
    run.start();
    return () => run.stop();
  }, [values, still]);
  if (still) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="confettis">
      {PIECES.map((p, i) => {
        const v = values[i];
        return (
          <Animated.View
            key={i}
            style={{
              position: 'absolute',
              top: -20,
              left: `${p.x * 100}%`,
              width: p.size,
              height: p.size * 1.6,
              borderRadius: 2,
              backgroundColor: p.color,
              opacity: v.interpolate({ inputRange: [0, 0.08, 0.8, 1], outputRange: [0, 1, 1, 0] }),
              transform: [
                { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, height * p.fall], easing: EASE_OUT }) },
                { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, p.drift] }) },
                { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.turn}deg`] }) },
              ],
            }}
          />
        );
      })}
    </View>
  );
}
