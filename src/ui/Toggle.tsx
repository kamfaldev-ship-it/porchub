import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet } from 'react-native';
import { DUR, EASE_OUT, haptic, useReducedMotion } from './motion';
import { colors } from './theme';

/** Interrupteur de la maquette, identique sur iOS et Android. Le rond glisse et la couleur suit. */
export function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (next: boolean) => void }) {
  const [t] = useState(() => new Animated.Value(value ? 1 : 0));
  const still = useReducedMotion();
  useEffect(() => {
    // La couleur ne passe pas par le moteur natif : tout le petit interrupteur reste côté JS.
    const a = Animated.timing(t, { toValue: value ? 1 : 0, duration: still ? 0 : DUR.base, easing: EASE_OUT, useNativeDriver: false });
    a.start();
    return () => a.stop();
  }, [t, value, still]);
  const backgroundColor = t.interpolate({ inputRange: [0, 1], outputRange: ['#B5A590', '#2E9E5B'] });
  const translateX = t.interpolate({ inputRange: [0, 1], outputRange: [0, 24] });
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      aria-checked={value}
      onPress={() => {
        haptic.light();
        onChange(!value);
      }}
      style={styles.touch}>
      <Animated.View style={[styles.track, { backgroundColor }]}>
        <Animated.View style={[styles.thumb, { transform: [{ translateX }] }]} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  touch: { width: 56, height: 44, justifyContent: 'center' },
  track: { width: 56, height: 32, borderRadius: 99 },
  thumb: { position: 'absolute', top: 4, left: 4, width: 24, height: 24, borderRadius: 99, backgroundColor: colors.blanc, boxShadow: '0px 2px 4px rgba(58,26,20,0.2)' },
});
