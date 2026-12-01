import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconName } from './Icon';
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
          <Pressable key={tab} accessibilityRole="tab" accessibilityLabel={`Onglet ${tab}`} accessibilityState={{ selected: on }} aria-selected={on} onPress={() => onPress(tab)} style={styles.tab}>
            <Icon name={ICONS[tab]} size={24} color={color} />
            <Text style={{ fontFamily: fonts.textBold, fontSize: 12, color }}>{tab}</Text>
            <View style={{ width: 5, height: 5, borderRadius: 99, backgroundColor: on ? colors.orange : 'transparent' }} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', justifyContent: 'space-around', backgroundColor: colors.blanc, paddingTop: 8, paddingHorizontal: 8, borderTopLeftRadius: 24, borderTopRightRadius: 24, boxShadow: '0px -6px 20px rgba(58,26,20,0.08)' },
  tab: { minWidth: 68, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 2 },
});
