import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COMMUNES } from '@/state/preferences';
import { Chip } from './Chip';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import { SheetHead } from './SheetHead';
import { colors, fonts } from './theme';
import { vendorText } from './VendorStep';

export function CommuneField({ value, onChange }: { value: string; onChange: (commune: string) => void }) {
  const [choosing, setChoosing] = useState(false);
  return (
    <View>
      <Text style={vendorText.label}>Commune</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={value ? `Commune : ${value}` : 'Choisir la commune'} onPress={() => setChoosing(true)} style={styles.select}>
        <Text style={[styles.selected, !value && { color: colors.taupe }]}>{value || 'Choisis ta commune'}</Text>
        <Icon name="chev-r" size={20} color={colors.taupe} />
      </Pressable>
      {choosing && (
        <Sheet visible onClose={() => setChoosing(false)}>
          <SheetHead title="Ta commune" onClose={() => setChoosing(false)} />
          <View style={vendorText.chips}>
            {COMMUNES.map((c) => (
              <Chip
                key={c}
                label={c}
                on={c === value}
                onPress={() => {
                  if (c !== value) onChange(c);
                  setChoosing(false);
                }}
              />
            ))}
          </View>
        </Sheet>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  select: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 16, borderRadius: 18, borderWidth: 2, borderColor: colors.sable, backgroundColor: colors.blanc },
  selected: { flex: 1, fontFamily: fonts.textSemi, fontSize: 17, color: colors.brun },
});
