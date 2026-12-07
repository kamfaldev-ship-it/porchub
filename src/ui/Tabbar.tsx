import { BlurView } from 'expo-blur';
import { useEffect, useState } from 'react';
import { Animated, LayoutChangeEvent, Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconName } from './Icon';
import { haptic, native, Press, useReducedMotion } from './motion';
import { colors, fonts } from './theme';

export const TABS = ['Carte', 'Liste', 'Favoris', 'Profil'] as const;
export type Tab = (typeof TABS)[number];
const ICONS: Record<Tab, IconName> = { Carte: 'map', Liste: 'list', Favoris: 'heart', Profil: 'user' };

/** Hauteur de la capsule, et marge autour d'elle. */
const BAR = 66;
const PAD = 6;
const GAP = 14;

/** Place que la barre prend en bas de l'écran : les listes la prévoient pour que rien ne reste caché dessous. */
export function useTabbarSpace() {
  const { bottom } = useSafeAreaInsets();
  return BAR + Math.max(bottom, 12) + GAP;
}

/** Dernier onglet affiché par groupe : chaque écran a sa barre, la pastille repart d'où elle était pour glisser jusqu'au nouvel onglet. */
const lastIndex: Record<string, number> = {};

export type GlassItem = { key: string; label: string; icon: IconName; filled?: boolean };

/**
 * Barre d'onglets flottante en verre dépoli, à la manière d'Apple Musique ou de FotMob.
 * Elle passe au-dessus du contenu : les écrans gardent un bas de page libre avec `useTabbarSpace`.
 */
export function Tabbar({ active, onPress }: { active: Tab; onPress: (tab: Tab) => void }) {
  const items: GlassItem[] = TABS.map((tab) => ({ key: tab, label: tab, icon: ICONS[tab], filled: tab === 'Favoris' }));
  return <GlassTabs group="client" items={items} active={active} onPress={(key) => onPress(key as Tab)} />;
}

/** La capsule de verre, commune à l'espace client et à l'espace vendeur. */
export function GlassTabs({ group, items, active, onPress }: { group: string; items: GlassItem[]; active: string; onPress: (key: string) => void }) {
  const insets = useSafeAreaInsets();
  const count = items.length;
  const index = Math.max(0, items.findIndex((it) => it.key === active));
  const [width, setWidth] = useState(0);
  const [pos] = useState(() => new Animated.Value(lastIndex[group] ?? index));
  const still = useReducedMotion();

  useEffect(() => {
    lastIndex[group] = index;
    if (still) return pos.setValue(index);
    const slide = Animated.spring(pos, { toValue: index, useNativeDriver: native, speed: 13, bounciness: 9 });
    slide.start();
    return () => slide.stop();
  }, [index, pos, still, group]);

  const tabWidth = Math.max(0, (width - PAD * 2 - 2) / count);
  const translateX = pos.interpolate({ inputRange: [0, Math.max(1, count - 1)], outputRange: [0, tabWidth * Math.max(1, count - 1)] });
  // Un léger étirement pendant le glissement : la pastille « s'allonge » entre deux onglets.
  const steps = Array.from({ length: Math.max(1, count - 1) * 2 + 1 }, (_, i) => i / 2);
  const stretch = pos.interpolate({ inputRange: steps, outputRange: steps.map((v) => (Number.isInteger(v) ? 1 : 1.12)), extrapolate: 'clamp' });
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      <View style={styles.shadow}>
        <View style={styles.glass} onLayout={onLayout}>
          <BlurView intensity={Platform.OS === 'android' ? 40 : 75} tint="light" experimentalBlurMethod="dimezisBlurView" style={StyleSheet.absoluteFill} />
          {/* Voile laiteux et reflet du bord haut : ce qui donne l'épaisseur du verre. */}
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.milk]} />
          <View pointerEvents="none" style={styles.shine} />
          {tabWidth > 0 && (
            <Animated.View pointerEvents="none" style={[styles.pill, { width: tabWidth, transform: [{ translateX }, { scaleX: stretch }] }]} />
          )}
          <View style={styles.row}>
            {items.map((item, i) => (
              <TabButton key={item.key} item={item} index={i} pos={pos} on={item.key === active} onPress={() => {
                if (item.key !== active) haptic.tap();
                onPress(item.key);
              }} />
            ))}
          </View>
        </View>
      </View>
    </View>
  );
}

function TabButton({ item, index, pos, on, onPress }: { item: GlassItem; index: number; pos: Animated.Value; on: boolean; onPress: () => void }) {
  const tab = item.label;
  // 1 quand la pastille est sur cet onglet, 0 quand elle est à un onglet ou plus.
  const focus = pos.interpolate({ inputRange: [index - 1, index, index + 1], outputRange: [0, 1, 0], extrapolate: 'clamp' });
  const scale = focus.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] });
  const lift = focus.interpolate({ inputRange: [0, 1], outputRange: [0, -2] });
  return (
    <Press
      scaleTo={0.9}
      accessibilityRole="tab"
      accessibilityLabel={`Onglet ${tab}`}
      accessibilityState={{ selected: on }}
      aria-selected={on}
      onPress={onPress}
      style={styles.tab}>
      <Animated.View style={{ transform: [{ translateY: lift }, { scale }] }}>
        <Icon name={item.icon} size={24} color={colors.taupe} />
        {/* Même icône en orange, qui apparaît en fondu quand la pastille arrive. */}
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: focus }]}>
          <Icon name={item.icon} size={24} color={colors.orangeFonce} filled={item.filled} />
        </Animated.View>
      </Animated.View>
      <View>
        <Text style={[styles.label, { color: colors.taupe }]}>{tab}</Text>
        <Animated.Text style={[styles.label, StyleSheet.absoluteFill, { color: colors.orangeFonce, opacity: focus }]}>{tab}</Animated.Text>
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  // Posée sur le bas de l'écran, centrée, sans bloquer les touches autour de la capsule.
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', paddingHorizontal: 16 },
  shadow: { width: '100%', maxWidth: 440, borderRadius: BAR / 2, boxShadow: '0px 12px 32px rgba(58,26,20,0.22), 0px 2px 6px rgba(58,26,20,0.08)' },
  glass: { height: BAR, borderRadius: BAR / 2, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.75)', padding: PAD },
  milk: { backgroundColor: 'rgba(255,255,255,0.4)' },
  shine: { position: 'absolute', top: 0, left: 24, right: 24, height: 1, backgroundColor: 'rgba(255,255,255,0.95)' },
  pill: { position: 'absolute', top: PAD, left: PAD, bottom: PAD, borderRadius: (BAR - PAD * 2) / 2, backgroundColor: 'rgba(249,106,27,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.85)' },
  row: { flex: 1, flexDirection: 'row' },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  label: { fontFamily: fonts.textBold, fontSize: 11.5, textAlign: 'center' },
});
