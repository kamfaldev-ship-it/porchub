import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { MenuItem } from '@/data/details';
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
  /** Position du plat en cours de saisie ; `menu.length` : un nouveau. */
  const [editing, setEditing] = useState<number | null>(null);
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
      {menu.length > 0 ? (
        <Rows>
          {menu.map((item, i) => (
            <View key={i} style={[styles.row, i > 0 && styles.line]}>
              <Pressable accessibilityRole="button" accessibilityLabel={i === star ? `${item.name} : plat phare` : `Choisir ${item.name} comme plat phare`} accessibilityState={{ selected: i === star }} aria-selected={i === star} onPress={() => change({ menu, star: i })} style={styles.touch}>
                <Icon name="star" size={22} filled={i === star} color={i === star ? '#F5B82E' : '#B5A590'} />
              </Pressable>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.price}>{formatPrice(item.price)} F</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Modifier ${item.name}`} onPress={() => setEditing(i)} style={styles.touch}>
                <Icon name="pencil" size={20} color={colors.taupe} />
              </Pressable>
            </View>
          ))}
        </Rows>
      ) : (
        <Text style={pageText.body}>Aucun plat pour le moment. Ajoutes-en un : les clients choisissent souvent d’après le menu.</Text>
      )}
      {menu.length > 0 && <Text style={pageText.help}>L’étoile marque ton plat phare, affiché dans la fiche rapide.</Text>}
      <Btn label="Ajouter un plat" icon="plus" kind="outline" block disabled={menu.length >= MAX_MENU} onPress={() => setEditing(menu.length)} />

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
          item={menu[editing]}
          onClose={() => setEditing(null)}
          onSave={(item) => change({ menu: editing < menu.length ? menu.map((m, i) => (i === editing ? item : m)) : [...menu, item], star })}
          onDelete={() => change(removeItem(menu, star, editing))}
        />
      )}
    </VendorPage>
  );
}

function ItemSheet({ item, onSave, onDelete, onClose }: { item: MenuItem | undefined; onSave: (item: MenuItem) => void; onDelete: () => void; onClose: () => void }) {
  const [input, setInput] = useState<ItemInput>({ name: item?.name ?? '', price: item ? String(item.price) : '' });
  const [error, setError] = useState<string | null>(null);
  const edit = (patch: Partial<ItemInput>) => { setError(null); setInput((current) => ({ ...current, ...patch })); };
  const submit = () => {
    const problem = itemError(input);
    if (problem) return setError(problem);
    onSave({ name: input.name.trim(), price: Number(input.price) });
  };
  return (
    <Sheet visible onClose={onClose}>
      <SheetHead title={item ? 'Modifier le plat' : 'Nouveau plat'} onClose={onClose} />
      <Field label="Nom du plat" placeholder="Porc braisé, demi-portion" maxLength={MAX_ITEM_NAME} value={input.name} onChangeText={(name) => edit({ name })} />
      <Field label="Prix (F)" placeholder="3500" keyboardType="number-pad" maxLength={7} value={input.price} onChangeText={(t) => edit({ price: digits(t) })} />
      {error && <Text accessibilityRole="alert" style={pageText.error}>{error}</Text>}
      <Btn label={item ? 'Valider le plat' : 'Ajouter'} block onPress={submit} />
      {item && <Btn label="Retirer ce plat" kind="danger" block onPress={onDelete} />}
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
});
