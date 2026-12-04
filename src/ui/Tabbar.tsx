import { useEffect, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconName } from './Icon';
import { haptic, native, Press, useReducedMotion } from './motion';
import { colors, fonts } from './theme';

export const TABS = ['Carte', 'Liste', 'Favoris', 'Profil'] as const;
export type Tab = (typeof TABS)[number];
const ICONS: Record<Tab, IconName> = { Carte: 'map', Liste: 'list', Favoris: 'heart', Profil: 'user' };

export function Tabbar({ active, onPress }: { active: Tab; onPress: (tab: Tab) => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {TABS.map((tab) => {
        const on = tab === active;
        const color = on ? colors.orangeFonce : colors.taupe;
        return (
          <Press
            key={tab}
            scaleTo={0.9}
            accessibilityRole="tab"
            accessibilityLabel={`Onglet ${tab}`}
            accessibilityState={{ selected: on }}
            aria-selected={on}
            onPress={() => {
              if (!on) haptic.tap();
              onPress(tab);
            }}
            style={styles.tab}>
            {on ? <ActiveIcon name={ICONS[tab]} color={color} /> : <Icon name={ICONS[tab]} size={24} color={color} />}
            <Text style={{ fontFamily: fonts.textBold, fontSize: 12, color }}>{tab}</Text>
            {on ? <ActiveDot /> : <View style={styles.dot} />}
          </Press>
        );
      })}
    </View>
  );
}

/** L'onglet choisi rebondit à l'arrivée de l'écran. */
function ActiveIcon({ name, color }: { name: IconName; color: string }) {
  const [t] = useState(() => new Animated.Value(0));
  const still = useReducedMotion();
  useEffect(() => {
    if (still) return t.setValue(1);
    Animated.spring(t, { toValue: 1, useNativeDriver: native, speed: 12, bounciness: 14 }).start();
  }, [t, still]);
  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [4, 0] });
  const scale = t.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] });
  return (
    <Animated.View style={{ transform: [{ translateY }, { scale }] }}>
      <Icon name={name} size={24} color={color} />
    </Animated.View>
  );
}

function ActiveDot() {
  const [scale] = useState(() => new Animated.Value(0));
  const still = useReducedMotion();
  useEffect(() => {
    if (still) return scale.setValue(1);
    Animated.spring(scale, { toValue: 1, delay: 60, useNativeDriver: native, speed: 14, bounciness: 12 }).start();
  }, [scale, still]);
  return <Animated.View style={[styles.dot, { backgroundColor: colors.orange, transform: [{ scale }] }]} />;
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', justifyContent: 'space-around', backgroundColor: colors.blanc, paddingTop: 8, paddingHorizontal: 8, borderTopLeftRadius: 24, borderTopRightRadius: 24, boxShadow: '0px -6px 20px rgba(58,26,20,0.08)' },
  tab: { minWidth: 68, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 2 },
  dot: { width: 5, height: 5, borderRadius: 99 },
});
