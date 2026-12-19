import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MAX_NOTE, MENU_SECTIONS, type MenuItem, type MenuKind } from '@/data/details';
import { itemError, ItemInput, MAX_ITEM_NAME } from '@/data/space';
import { digits } from '@/data/vendor';
import { Btn } from './Btn';
import { Sheet } from './Sheet';
import { SheetHead } from './SheetHead';
import { colors, fonts } from './theme';
import { pageText } from './VendorPage';
import { Field } from './VendorStep';

/** Saisie d'une ligne du menu (plat, accompagnement, boisson, dessert), avec idées à toucher. `help` : la phrase du bas. */
export function MenuItemSheet({ kind, item, taken, help, onSave, onDelete, onClose }: { kind: MenuKind; item: MenuItem | undefined; taken: string[]; help?: string; onSave: (item: MenuItem) => void; onDelete: () => void; onClose: () => void }) {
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
      {!!help && <Text style={pageText.help}>{help}</Text>}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  ideas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  idea: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 99, backgroundColor: colors.peche },
  ideaText: { fontFamily: fonts.textBold, fontSize: 14, color: colors.orangeFonce },
});
