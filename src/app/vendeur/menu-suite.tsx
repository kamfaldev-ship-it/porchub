import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { kindOf, MENU_SECTIONS, type MenuItem, type MenuKind } from '@/data/details';
import { formatPrice } from '@/data/logic';
import { EXTRA_KINDS, MAX_MENU_EXTRAS, SpotDraft } from '@/data/vendor';
import { useStep } from '@/state/useStep';
import { Btn } from '@/ui/Btn';
import { Icon } from '@/ui/Icon';
import { MenuItemSheet } from '@/ui/MenuItemSheet';
import { colors, fonts } from '@/ui/theme';
import { Rows } from '@/ui/VendorPage';
import { VendorGate, VendorStep, vendorText } from '@/ui/VendorStep';

export default function MenuSuiteVendeur() {
  return <VendorGate>{(draft) => <MenuSuite draft={draft} />}</VendorGate>;
}

/** Titre des rubriques de cette étape : le plat principal est déjà saisi, les plats ici sont « les autres ». */
const TITLES: Partial<Record<MenuKind, string>> = { plat: 'Autres plats' };

/** Vendeur 04 ter · Le reste du menu : accompagnements, boissons, autres plats, desserts. Tout est facultatif. */
function MenuSuite({ draft }: { draft: SpotDraft }) {
  const { set, back } = useStep(draft, 'menu', '/vendeur/menu');
  const menu = draft.menu ?? [];
  /** Ligne en cours de saisie : sa rubrique et sa position ; `menu.length` : une nouvelle. */
  const [editing, setEditing] = useState<{ kind: MenuKind; index: number } | null>(null);
  const save = (next: MenuItem[]) => {
    set({ menu: next });
    setEditing(null);
  };
  // Rien à vérifier : chaque ligne l'a été en l'ajoutant. `navigate` n'empile pas deux fois l'écran suivant.
  const go = () => router.navigate('/vendeur/horaires');

  return (
    <VendorStep title="Ton menu" step={4} heading="Complète ton menu." onBack={back} action={{ label: menu.length ? 'Suivant' : 'Passer', onPress: go }}>
      <Text style={vendorText.body}>Accompagnements, boissons, autres plats, desserts : ajoute ce que tu veux avec son prix, ou passe cette étape. Tu pourras compléter ton menu plus tard.</Text>
      {EXTRA_KINDS.map((kind) => {
        const section = MENU_SECTIONS[kind];
        const lines = menu.map((item, index) => ({ item, index })).filter(({ item }) => kindOf(item) === kind);
        return (
          <View key={kind} style={styles.section}>
            <Text accessibilityRole="header" style={vendorText.sub}>{`${TITLES[kind] ?? section.title} (facultatif)`}</Text>
            {lines.length > 0 && (
              <Rows>
                {lines.map(({ item, index }, n) => (
                  <View key={index} style={[styles.row, n > 0 && styles.line]}>
                    <View style={{ flex: 1, paddingLeft: 10 }}>
                      <Text style={styles.name}>{item.name}</Text>
                      {!!item.note && <Text style={styles.note}>{item.note}</Text>}
                      <Text style={styles.price}>{formatPrice(item.price)} F</Text>
                    </View>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Modifier ${item.name}`} onPress={() => setEditing({ kind, index })} style={styles.touch}>
                      <Icon name="pencil" size={20} color={colors.taupe} />
                    </Pressable>
                  </View>
                ))}
              </Rows>
            )}
            <Btn label={kind === 'plat' ? 'Ajouter un autre plat' : section.add} icon="plus" kind="outline" block disabled={menu.length >= MAX_MENU_EXTRAS} onPress={() => setEditing({ kind, index: menu.length })} />
          </View>
        );
      })}

      {editing !== null && (
        <MenuItemSheet
          kind={editing.kind}
          item={menu[editing.index]}
          taken={[...menu.filter((m) => kindOf(m) === editing.kind).map((m) => m.name), ...(editing.kind === 'plat' ? [draft.dishName.trim()] : [])]}
          onClose={() => setEditing(null)}
          onSave={(item) => save(editing.index < menu.length ? menu.map((m, i) => (i === editing.index ? item : m)) : [...menu, item])}
          onDelete={() => save(menu.filter((_, i) => i !== editing.index))}
        />
      )}
    </VendorStep>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 64, paddingVertical: 6 },
  line: { borderTopWidth: 1, borderTopColor: '#F4EDE0' },
  touch: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: fonts.textSemi, fontSize: 15, color: colors.brun },
  note: { fontFamily: fonts.textSemi, fontSize: 13, color: colors.taupe },
  price: { fontFamily: fonts.display, fontSize: 16, color: colors.orangeFonce },
});
