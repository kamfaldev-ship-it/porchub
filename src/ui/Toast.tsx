import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text } from 'react-native';
import { native } from './motion';
import { colors, fonts } from './theme';

export function useToast() {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((text: string) => {
    clearTimeout(timer.current);
    setMessage(text);
    timer.current = setTimeout(() => setMessage(null), 3500);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return { message, show };
}

export function Toast({ message }: { message: string | null }) {
  if (!message) return null;
  // Une clé par message : chaque nouveau message arrive avec son petit rebond.
  return <ToastBody key={message} message={message} />;
}

function ToastBody({ message }: { message: string }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const a = Animated.spring(t, { toValue: 1, useNativeDriver: native, speed: 16, bounciness: 8 });
    a.start();
    return () => a.stop();
  }, [t]);
  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [16, 0] });
  const scale = t.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] });
  return (
    <Animated.View accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.toast, { opacity: t, transform: [{ translateY }, { scale }] }]}>
      <Text style={styles.text}>{message}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: { backgroundColor: colors.brun, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14 },
  text: { fontFamily: fonts.textBold, fontSize: 14, color: colors.creme, textAlign: 'center' },
});
