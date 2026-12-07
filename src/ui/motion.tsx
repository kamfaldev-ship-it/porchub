import * as Haptics from 'expo-haptics';
import { ReactNode, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, PressableProps, StyleProp, View, ViewStyle } from 'react-native';

/**
 * Mouvements de l'app : une seule source pour les durées, les courbes et les petites animations.
 * Tout passe par l'API Animated de React Native (rien à ajouter à Expo Go) et tout se coupe
 * quand le téléphone demande de réduire les animations.
 */
export const native = Platform.OS !== 'web';

/** Durées en millisecondes : courtes pour répondre au doigt, plus longues pour ce qui arrive. */
export const DUR = { press: 90, fast: 170, base: 260, slow: 420 } as const;
export const EASE_OUT = Easing.out(Easing.cubic);
export const EASE_IN = Easing.in(Easing.cubic);
export const EASE_SINE = Easing.inOut(Easing.sin);

// « Réduire les animations » du téléphone, lu une fois puis suivi.
let reduced = false;
const listeners = new Set<() => void>();
const setReduced = (v: boolean) => {
  reduced = v;
  listeners.forEach((l) => l());
};
AccessibilityInfo.isReduceMotionEnabled?.().then(setReduced, () => {});
AccessibilityInfo.addEventListener?.('reduceMotionChanged', setReduced);
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export const useReducedMotion = () => useSyncExternalStore(subscribe, () => reduced, () => reduced);

/** Retours au toucher (rien sur le web). */
export const haptic = {
  tap: () => native && Haptics.selectionAsync().catch(() => {}),
  light: () => native && Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}),
  success: () => native && Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type PressProps = Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle>; scaleTo?: number; children: ReactNode };

/** Bouton qui s'enfonce légèrement sous le doigt et revient avec un petit rebond. */
export function Press({ style, scaleTo = 0.96, onPressIn, onPressOut, children, ...rest }: PressProps) {
  const [scale] = useState(() => new Animated.Value(1));
  const still = useReducedMotion();
  const go = (toValue: number) => {
    if (still) return;
    Animated.spring(scale, { toValue, useNativeDriver: native, speed: 48, bounciness: toValue === 1 ? 10 : 0 }).start();
  };
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => {
        go(scaleTo);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        go(1);
        onPressOut?.(e);
      }}
      style={[style, { transform: [{ scale }] }]}>
      {children}
    </AnimatedPressable>
  );
}

type AppearProps = { delay?: number; from?: number; duration?: number; style?: StyleProp<ViewStyle>; children: ReactNode };

/** Arrivée douce : fondu et petite montée. */
export function Appear({ delay = 0, from = 14, duration = DUR.slow, style, children }: AppearProps) {
  const [t] = useState(() => new Animated.Value(reduced ? 1 : 0));
  useEffect(() => {
    if (reduced) return;
    const a = Animated.timing(t, { toValue: 1, duration, delay, easing: EASE_OUT, useNativeDriver: native });
    a.start();
    return () => a.stop();
  }, [t, delay, duration]);
  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [from, 0] });
  return <Animated.View style={[style, { opacity: t, transform: [{ translateY }] }]}>{children}</Animated.View>;
}

/** Délai d'entrée d'un élément de liste : 45 ms d'écart, seulement pour les premiers. */
export const stagger = (index?: number) => (index === undefined || index > 7 ? 0 : index * 45);

/** Petit « pop » chaque fois que `trigger` change (étoile choisie, cœur rempli…). */
export function Pop({ trigger, children, style }: { trigger: unknown; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const [scale] = useState(() => new Animated.Value(1));
  const seen = useRef(false);
  useEffect(() => {
    if (!seen.current) {
      seen.current = true; // pas de pop à l'arrivée de l'écran
      return;
    }
    if (reduced) return;
    scale.setValue(0.7);
    Animated.spring(scale, { toValue: 1, useNativeDriver: native, speed: 14, bounciness: 16 }).start();
  }, [trigger, scale]);
  return <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>;
}

/** Mascotte vivante : elle arrive en rebondissant puis flotte doucement. */
export function Float({ children, amplitude = 6, delay = 0 }: { children: ReactNode; amplitude?: number; delay?: number }) {
  const [enter] = useState(() => new Animated.Value(reduced ? 1 : 0));
  const [bob] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 1500, easing: EASE_SINE, useNativeDriver: native }),
        Animated.timing(bob, { toValue: 0, duration: 1500, easing: EASE_SINE, useNativeDriver: native }),
      ]),
    );
    const all = Animated.sequence([Animated.spring(enter, { toValue: 1, delay, useNativeDriver: native, speed: 9, bounciness: 12 }), loop]);
    all.start();
    return () => all.stop();
  }, [enter, bob, delay]);
  const scale = enter.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] });
  const translateY = bob.interpolate({ inputRange: [0, 1], outputRange: [0, -amplitude] });
  return <Animated.View style={{ opacity: enter.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }), transform: [{ translateY }, { scale }] }}>{children}</Animated.View>;
}

/** Point « vivant » : un anneau s'élargit et s'efface en douceur. Fixe si les animations sont réduites. */
export function PulseDot({ color, size = 8, live = true }: { color: string; size?: number; live?: boolean }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!live || reduced) return;
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: 1900, easing: EASE_OUT, useNativeDriver: native }));
    loop.start();
    return () => loop.stop();
  }, [t, live]);
  const scale = t.interpolate({ inputRange: [0, 1], outputRange: [1, 2.8] });
  const opacity = t.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] });
  const dot = { width: size, height: size, borderRadius: size / 2, backgroundColor: color };
  return (
    <View style={{ width: size, height: size }}>
      {live && <Animated.View pointerEvents="none" style={[dot, { position: 'absolute', opacity, transform: [{ scale }] }]} />}
      <View style={dot} />
    </View>
  );
}
