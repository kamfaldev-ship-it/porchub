import Slider from '@react-native-community/slider';
import { ReactNode, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BUDGETS, Criteria, DISTANCES, filterSpots, formatDistance, NO_CRITERIA, RATINGS, toggleIn, TYPE_LABELS } from '@/data/logic';
import { DISHES, EQUIPMENTS, SpotType } from '@/data/spots';
import { back, goTo } from '@/nav';
import { COMMUNES } from '@/state/preferences';
import { useOrigin, useSearch } from '@/state/search';
import { useSpots } from '@/state/spots';
import { useNow } from '@/state/useNow';
import { Btn } from '@/ui/Btn';
import { Chip } from '@/ui/Chip';
import { Icon } from '@/ui/Icon';
import { colors, fonts } from '@/ui/theme';

const TYPES: SpotType[] = ['maquis', 'four', 'rue', 'braise', 'boucher'];
const FIRST_COMMUNES = ['Cocody', 'Plateau', 'Marcory', 'Treichville', 'Yopougon'];
// La dernière position du curseur signifie « pas de limite ».
const NO_LIMIT = DISTANCES.length;

export const distanceLabel = (m: number | null) => (m === null ? 'Toutes distances' : `Moins de ${m >= 1000 ? `${String(m / 1000).replace('.', ',')} km` : formatDistance(m)}`);

/** 10 · Filtres avancés. Rien ne change tant qu'on n'a pas touché « Voir … spots ». */
export default function Filtres() {
  const { criteria, setCriteria } = useSearch();
  const origin = useOrigin();
  const { spots } = useSpots();
  const now = useNow();
  const [draft, setDraft] = useState<Criteria>(criteria);
  const [allCommunes, setAllCommunes] = useState(false);
  const set = (patch: Partial<Criteria>) => setDraft((d) => ({ ...d, ...patch }));
  const count = filterSpots(spots, draft, now, origin).length;
  const step = draft.maxDistance === null ? NO_LIMIT : DISTANCES.indexOf(draft.maxDistance as (typeof DISTANCES)[number]);
  // Une commune choisie reste visible même quand la liste est repliée.
  const communes = allCommunes ? [...COMMUNES] : COMMUNES.filter((c) => FIRST_COMMUNES.includes(c) || draft.communes.includes(c));

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Fermer" onPress={() => back('/liste')} style={styles.close}>
          <Icon name="x" />
        </Pressable>
        <Text accessibilityRole="header" style={styles.title}>Filtres</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Réinitialiser" onPress={() => setDraft(NO_CRITERIA)} style={styles.reset}>
          <Text style={[styles.link, styles.underline]}>Réinitialiser</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        <View>
          <View style={styles.between}>
            <Text style={styles.section}>Distance</Text>
            <Text style={styles.link}>{distanceLabel(draft.maxDistance)}</Text>
          </View>
          <Slider
            accessibilityLabel="Distance maximale"
            minimumValue={0}
            maximumValue={NO_LIMIT}
            step={1}
            value={step}
            onValueChange={(v) => set({ maxDistance: DISTANCES[Math.round(v)] ?? null })}
            minimumTrackTintColor={colors.orange}
            maximumTrackTintColor={colors.sable}
            thumbTintColor={colors.orange}
            style={{ height: 44 }}
          />
          <View style={styles.between}>
            <Text style={styles.hint}>500 m</Text>
            <Text style={styles.hint}>Sans limite</Text>
          </View>
        </View>

        <Section title="Note minimale">
          {RATINGS.map((r) => (
            <Chip key={r.label} label={r.label} on={draft.minRating === r.value} onPress={() => set({ minRating: r.value })} />
          ))}
        </Section>

        <View style={{ gap: 4 }}>
          <Toggle label="Ouvert maintenant" value={draft.openNow} onChange={(openNow) => set({ openNow })} />
          <Toggle label="Ferme tard" hint="Après 23 h" value={draft.openLate} onChange={(openLate) => set({ openLate })} />
        </View>

        <Section title="Budget">
          {BUDGETS.map((b) => (
            <Chip key={b.label} label={b.label} on={draft.budgets.includes(b.label)} onPress={() => set({ budgets: toggleIn(draft.budgets, b.label) })} />
          ))}
        </Section>

        <Section title="Type">
          {TYPES.map((t) => (
            <Chip key={t} label={TYPE_LABELS[t]} on={draft.types.includes(t)} onPress={() => set({ types: toggleIn(draft.types, t) })} />
          ))}
          <Chip label="Livraison" on={draft.delivery} onPress={() => set({ delivery: !draft.delivery })} />
          <Chip label="À emporter" on={draft.takeaway} onPress={() => set({ takeaway: !draft.takeaway })} />
        </Section>

        <Section title="Plats">
          {DISHES.map((d) => (
            <Chip key={d} label={d} on={draft.dishes.includes(d)} onPress={() => set({ dishes: toggleIn(draft.dishes, d) })} />
          ))}
        </Section>

        <Section title="Commune">
          {communes.map((c) => (
            <Chip key={c} label={c} on={draft.communes.includes(c)} onPress={() => set({ communes: toggleIn(draft.communes, c) })} />
          ))}
          {!allCommunes && communes.length < COMMUNES.length && <Chip label={`+ ${COMMUNES.length - communes.length} autres`} onPress={() => setAllCommunes(true)} />}
        </Section>

        <Section title="Équipements">
          {EQUIPMENTS.map((e) => (
            <Chip key={e} label={e} on={draft.equipments.includes(e)} onPress={() => set({ equipments: toggleIn(draft.equipments, e) })} />
          ))}
        </Section>
      </ScrollView>

      <View style={styles.footer}>
        <Btn
          label={count === 0 ? 'Aucun spot' : `Voir ${count} ${count > 1 ? 'spots' : 'spot'}`}
          disabled={count === 0}
          block
          onPress={() => {
            setCriteria(draft);
            goTo('/liste');
          }}
        />
      </View>
    </SafeAreaView>
  );
}

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <View>
    <Text style={[styles.section, { marginBottom: 10 }]}>{title}</Text>
    <View style={styles.chips}>{children}</View>
  </View>
);

const Toggle = ({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) => (
  <View style={styles.toggle}>
    <View>
      <Text style={styles.section}>{label}</Text>
      {hint && <Text style={styles.hint}>{hint}</Text>}
    </View>
    <Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: '#2E9E5B', false: '#B5A590' }} thumbColor={colors.blanc} ios_backgroundColor="#B5A590" {...({ activeThumbColor: colors.blanc } as object)} />
  </View>
);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.creme },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  close: { width: 44, height: 44, borderRadius: 99, backgroundColor: colors.blanc, alignItems: 'center', justifyContent: 'center', boxShadow: '0px 4px 12px rgba(58,26,20,0.12)' },
  title: { fontFamily: fonts.display, fontSize: 24, color: colors.brun },
  reset: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  link: { fontFamily: fonts.textBold, fontSize: 15, color: colors.orangeFonce },
  underline: { textDecorationLine: 'underline' },
  body: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24, gap: 22 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  section: { fontFamily: fonts.display, fontSize: 18, color: colors.brun },
  hint: { fontFamily: fonts.textSemi, fontSize: 13, color: colors.taupe },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  toggle: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 52 },
  footer: { paddingHorizontal: 20, paddingVertical: 12, borderTopWidth: 1, borderTopColor: '#EFE5D3', backgroundColor: colors.creme, boxShadow: '0px -6px 20px rgba(58,26,20,0.1)' },
});
