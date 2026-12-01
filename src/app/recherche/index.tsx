import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DISHES } from '@/data/spots';
import { back } from '@/nav';
import { useSearch } from '@/state/search';
import { Chip } from '@/ui/Chip';
import { Icon } from '@/ui/Icon';
import { SearchField } from '@/ui/SearchField';
import { colors, fonts } from '@/ui/theme';

const POPULAR_COMMUNES = ['Cocody', 'Yopougon', 'Marcory', 'Treichville'];

/** 11 · Recherche : récentes et suggestions */
export default function Recherche() {
  const { recents, remember, clearRecents } = useSearch();
  const [query, setQuery] = useState('');
  const run = (q: string) => {
    if (!q.trim()) return;
    remember(q);
    router.push({ pathname: '/recherche/resultats', params: { q: q.trim() } });
  };

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <SearchField value={query} onChange={setQuery} onSubmit={() => run(query)} onBack={() => back()} autoFocus highlighted />
        {recents.length > 0 && (
          <View>
            <View style={styles.between}>
              <Text style={styles.section}>Récentes</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Effacer l’historique" onPress={clearRecents} style={styles.clear}>
                <Text style={styles.link}>Effacer</Text>
              </Pressable>
            </View>
            {recents.map((r) => (
              <Pressable key={r} accessibilityRole="button" accessibilityLabel={`Rechercher à nouveau ${r}`} onPress={() => run(r)} style={styles.recent}>
                <Icon name="clock" size={20} color={colors.taupe} />
                <Text numberOfLines={1} style={styles.recentText}>{r}</Text>
              </Pressable>
            ))}
          </View>
        )}
        <View>
          <Text style={[styles.section, styles.title]}>Plats populaires</Text>
          <View style={styles.chips}>
            {DISHES.map((d) => (
              <Chip key={d} label={d} onPress={() => run(d)} />
            ))}
          </View>
        </View>
        <View>
          <Text style={[styles.section, styles.title]}>Communes</Text>
          <View style={styles.chips}>
            {POPULAR_COMMUNES.map((c) => (
              <Chip key={c} label={c} onPress={() => run(c)} />
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.creme },
  body: { paddingHorizontal: 16, paddingVertical: 16, gap: 24 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 4 },
  section: { fontFamily: fonts.display, fontSize: 20, color: colors.brun },
  title: { marginHorizontal: 4, marginBottom: 12 },
  clear: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  link: { fontFamily: fonts.textBold, fontSize: 14, color: colors.orangeFonce, textDecorationLine: 'underline' },
  recent: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: '#EFE5D3' },
  recentText: { flex: 1, fontFamily: fonts.textSemi, fontSize: 16, color: colors.brun },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
