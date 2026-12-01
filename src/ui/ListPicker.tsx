import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { track } from '@/data/events';
import { createList, listNameError, MAX_LIST_NAME, toggleFavorite } from '@/data/me';
import type { Spot } from '@/data/spots';
import { useMe } from '@/state/me';
import { Btn } from './Btn';
import { Icon } from './Icon';
import { NameForm } from './NameForm';
import { SheetHead, sheetText } from './SheetHead';
import { colors, fonts } from './theme';

/** Choix des listes d'un favori. À placer dans une feuille (`Sheet`). */
export function ListPicker({ spot, onClose }: { spot: Spot; onClose: () => void }) {
  const { me, apply } = useMe();
  const [creating, setCreating] = useState(false);

  if (creating)
    return (
      <>
        <SheetHead title="Nouvelle liste" onClose={() => setCreating(false)} />
        <NameForm
          label="Nom de la liste"
          submit="Créer et ajouter"
          maxLength={MAX_LIST_NAME}
          check={(name) => listNameError(me, name)}
          onSubmit={(name) => {
            track(spot, 'favorite');
            apply((m) => createList(m, `liste-${Date.now()}`, name, [spot.id]));
            setCreating(false);
          }}
        />
      </>
    );

  return (
    <>
      <SheetHead title="Mes listes" onClose={onClose} />
      <Text style={sheetText.body}>Dans quelles listes garder {spot.name} ?</Text>
      <View style={{ gap: 8 }}>
        {me.lists.map((list) => {
          const on = list.spotIds.includes(spot.id);
          return (
            <Pressable
              key={list.id}
              accessibilityRole="checkbox"
              accessibilityLabel={list.name}
              accessibilityState={{ checked: on }}
              aria-checked={on}
              onPress={() => {
                if (!on) track(spot, 'favorite');
                apply((m) => toggleFavorite(m, list.id, spot.id));
              }}
              style={[styles.row, on && styles.rowOn]}>
              <Text style={styles.name}>{list.name}</Text>
              <View style={[styles.box, on && styles.boxOn]}>{on && <Icon name="check" size={18} color={colors.brun} />}</View>
            </Pressable>
          );
        })}
      </View>
      <Btn label="Nouvelle liste" icon="plus" kind="outline" block onPress={() => setCreating(true)} />
      <Btn label="Terminé" block onPress={onClose} />
    </>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, borderRadius: 18, borderWidth: 2, borderColor: colors.sable, backgroundColor: colors.blanc },
  rowOn: { borderColor: colors.orange },
  name: { flex: 1, fontFamily: fonts.display, fontSize: 17, color: colors.brun },
  box: { width: 28, height: 28, borderRadius: 9, borderWidth: 2, borderColor: colors.sable, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.orange, borderColor: colors.orange },
});
