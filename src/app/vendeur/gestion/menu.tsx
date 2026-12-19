import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { kindOf, MENU_KINDS, MENU_SECTIONS, type MenuItem, type MenuKind } from '@/data/details';
import { formatPrice } from '@/data/logic';
import { server } from '@/data/server';
import { ManagedSpot, MAX_MENU, rangeError, removeItem } from '@/data/space';
import { digits } from '@/data/vendor';
import { Btn } from '@/ui/Btn';
import { Icon } from '@/ui/Icon';
import { MenuItemSheet } from '@/ui/MenuItemSheet';
import { colors, fonts } from '@/ui/theme';
import { Field, vendorText } from '@/ui/VendorStep';
import { pageText, Rows, SpaceGate, useSend, VendorPage, vendorBack } from '@/ui/VendorPage';

export default function MonMenu() {
  return <SpaceGate>{({ spot }) => <Menu spot={spot} />}</SpaceGate>;
}

/** Vendeur 16 · Menu et prix */
function Menu({ spot }: { spot: ManagedSpot }) {
  const [{ menu, star }, setList] = useState({ menu: spot.menu, star: spot.star });
  const [min, setMin] = useState(String(spot.priceMin || ''));
  const [max, setMax] = useState(String(spot.priceMax || ''));
  /** Ligne en cours de saisie : sa rubrique et sa position ; `menu.length` : une nouvelle. */
  const [editing, setEditing] = useState<{ kind: MenuKind; index: number } | null>(null);
  const { busy, error, setError, send } = useSend();
  const leave = () => vendorBack('/vendeur/gestion/fiche');
  const submit = () => {
    const problem = rangeError(min, max);
    if (problem) return setError(problem);
    void send(() => server().saveMenu(menu, star, Number(min), Number(max)), leave);
  };
  const change = (next: { menu: MenuItem[]; star: number }) => {
    setError(null);
    setList(next);
    setEditing(null);
  };

  return (
    <VendorPage
      title="Menu et prix"
      onBack={leave}
      footer={
        <>
          {error && <Text accessibilityRole="alert" style={pageText.error}>{error}</Text>}
          <Btn label={busy ? 'Envoi…' : 'Enregistrer'} block disabled={busy} onPress={submit} />
        </>
      }>
      <Text style={pageText.help}>Compose un menu complet : tes plats, ce qui les accompagne, les boissons et les desserts. Chaque ligne a son prix.</Text>
      {MENU_KINDS.map((kind) => {
        const section = MENU_SECTIONS[kind];
        const lines = menu.map((item, index) => ({ item, index })).filter(({ item }) => kindOf(item) === kind);
        return (
          <View key={kind} style={styles.section}>
            <Text accessibilityRole="header" style={vendorText.sub}>{section.title}</Text>
            {lines.length > 0 ? (
              <Rows>
                {lines.map(({ item, index }, n) => (
                  <View key={index} style={[styles.row, n > 0 && styles.line]}>
                    {kind === 'plat' && (
                      <Pressable accessibilityRole="button" accessibilityLabel={index === star ? `${item.name} : plat phare` : `Choisir ${item.name} comme plat phare`} accessibilityState={{ selected: index === star }} aria-selected={index === star} onPress={() => change({ menu, star: index })} style={styles.touch}>
                        <Icon name="star" size={22} filled={index === star} color={index === star ? '#F5B82E' : '#B5A590'} />
                      </Pressable>
                    )}
                    <View style={[{ flex: 1 }, kind !== 'plat' && { paddingLeft: 10 }]}>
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
            ) : (
              <Text style={pageText.body}>{kind === 'plat' ? 'Aucun plat pour le moment. Ajoutes-en un : les clients choisissent souvent d’après le menu.' : 'Rien pour le moment. Ce n’est pas obligatoire.'}</Text>
            )}
            {kind === 'plat' && lines.length > 0 && <Text style={pageText.help}>L’étoile marque ton plat phare, affiché dans la fiche rapide. Pour un plat, écris avec quoi il est servi (alloco, frites…).</Text>}
            <Btn label={section.add} icon="plus" kind="outline" block disabled={menu.length >= MAX_MENU} onPress={() => setEditing({ kind, index: menu.length })} />
          </View>
        );
      })}

      <Text style={vendorText.sub}>Fourchette de prix</Text>
      <View style={styles.range}>
        <View style={{ flex: 1 }}>
          <Field label="À partir de (F)" keyboardType="number-pad" maxLength={7} value={min} onChangeText={(t) => { setError(null); setMin(digits(t)); }} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Jusqu’à (F)" keyboardType="number-pad" maxLength={7} value={max} onChangeText={(t) => { setError(null); setMax(digits(t)); }} />
        </View>
      </View>

      {editing !== null && (
        <MenuItemSheet
          kind={editing.kind}
          help="Touche ensuite « Enregistrer » pour mettre ta fiche à jour."
          item={menu[editing.index]}
          taken={menu.filter((m) => kindOf(m) === editing.kind).map((m) => m.name)}
          onClose={() => setEditing(null)}
          onSave={(item) => change({ menu: editing.index < menu.length ? menu.map((m, i) => (i === editing.index ? item : m)) : [...menu, item], star })}
          onDelete={() => change(removeItem(menu, star, editing.index))}
        />
      )}
    </VendorPage>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 64, paddingVertical: 6 },
  line: { borderTopWidth: 1, borderTopColor: '#F4EDE0' },
  touch: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: fonts.textSemi, fontSize: 15, color: colors.brun },
  price: { fontFamily: fonts.display, fontSize: 16, color: colors.orangeFonce },
  range: { flexDirection: 'row', gap: 10 },
  section: { gap: 10 },
  note: { fontFamily: fonts.textSemi, fontSize: 13, color: colors.taupe },
});
