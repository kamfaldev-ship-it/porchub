import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { kindOf, MAX_NOTE, MENU_KINDS, MENU_SECTIONS, type MenuItem, type MenuKind } from '@/data/details';
import { formatPrice } from '@/data/logic';
import { server } from '@/data/server';
import { itemError, ItemInput, ManagedSpot, MAX_ITEM_NAME, MAX_MENU, rangeError, removeItem } from '@/data/space';
import { digits } from '@/data/vendor';
import { Btn } from '@/ui/Btn';
import { Icon } from '@/ui/Icon';
import { Sheet } from '@/ui/Sheet';
import { SheetHead } from '@/ui/SheetHead';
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
        <ItemSheet
          kind={editing.kind}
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

function ItemSheet({ kind, item, taken, onSave, onDelete, onClose }: { kind: MenuKind; item: MenuItem | undefined; taken: string[]; onSave: (item: MenuItem) => void; onDelete: () => void; onClose: () => void }) {
  const section = MENU_SECTIONS[kind];
  const [input, setInput] = useState<ItemInput>({ name: item?.name ?? '', price: item ? String(item.price) : '', note: item?.note ?? '' });
  const [error, setError] = useState<string | null>(null);
  const edit = (patch: Partial<ItemInput>) => { setError(null); setInput((current) => ({ ...current, ...patch })); };
  const submit = () => {
    const problem = itemError(input, kind);
    if (problem) return setError(problem);
    const note = (input.note ?? '').trim();
    // Un plat reste « {nom, prix} » tant qu'il n'a pas de précision : les anciens menus ne changent pas.
    onSave({ name: input.name.trim(), price: Number(input.price), ...(kind !== 'plat' ? { kind } : {}), ...(note ? { note } : {}) });
  };
  const ideas = section.suggestions.filter((name) => !taken.includes(name) || name === item?.name);
  return (
    <Sheet visible onClose={onClose}>
      <SheetHead title={item ? section.sheet[1] : section.sheet[0]} onClose={onClose} />
      <Field label={section.nameLabel} placeholder={section.namePlaceholder} maxLength={MAX_ITEM_NAME} value={input.name} onChangeText={(name) => edit({ name })} />
      {ideas.length > 0 && !item && (
        <View accessibilityLabel="Idées" style={styles.ideas}>
          {ideas.map((name) => (
            <Pressable key={name} accessibilityRole="button" accessibilityLabel={`Choisir ${name}`} onPress={() => edit({ name })} style={styles.idea}>
              <Text style={styles.ideaText}>{name}</Text>
            </Pressable>
          ))}
        </View>
      )}
      <Field label="Prix (F)" placeholder="3500" keyboardType="number-pad" maxLength={7} value={input.price} onChangeText={(t) => edit({ price: digits(t) })} />
      <Field label={section.noteLabel} placeholder={section.notePlaceholder} maxLength={MAX_NOTE} value={input.note ?? ''} onChangeText={(note) => edit({ note })} />
      {error && <Text accessibilityRole="alert" style={pageText.error}>{error}</Text>}
      <Btn label={item ? `Valider ${kind === 'plat' ? 'le plat' : 'la ligne'}` : 'Ajouter'} block onPress={submit} />
      {item && <Btn label={kind === 'plat' ? 'Retirer ce plat' : 'Retirer cette ligne'} kind="danger" block onPress={onDelete} />}
      <Text style={pageText.help}>Touche ensuite « Enregistrer » pour mettre ta fiche à jour.</Text>
    </Sheet>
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
  ideas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  idea: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 99, backgroundColor: colors.peche },
  ideaText: { fontFamily: fonts.textBold, fontSize: 14, color: colors.orangeFonce },
});
