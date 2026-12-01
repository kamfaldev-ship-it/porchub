/** Horaires de la semaine : interrupteur par jour, heures réglées dans une feuille. */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { copyMonday, DAY_LABELS, dayHours, hoursLabel, setDay, WEEK } from '@/data/vendor';
import type { DayHours } from '@/data/spots';
import { Btn } from './Btn';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import { SheetHead, sheetText } from './SheetHead';
import { Toggle } from './Toggle';
import { colors, fonts } from './theme';
import { vendorText } from './VendorStep';

export function WeekEditor({ hours, onChange }: { hours: DayHours[]; onChange: (next: (hours: DayHours[]) => DayHours[]) => void }) {
  const [editing, setEditing] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const day = editing === null ? null : hours[editing];
  const put = (i: number, next: (current: DayHours) => DayHours) => onChange((all) => setDay({ hours: all }, i, next(all[i])).hours);

  return (
    <>
      <Text style={styles.help}>Touche une heure pour la changer.</Text>
      <View style={styles.card}>
        {WEEK.map((i, row) => {
          const h = hours[i];
          return (
            <View key={i} style={[styles.row, row < 6 && styles.line]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${DAY_LABELS[i]} : ${hoursLabel(h)}`}
                accessibilityState={{ disabled: !h }}
                disabled={!h}
                onPress={() => setEditing(i)}
                style={styles.day}>
                <Text style={styles.dayName}>{DAY_LABELS[i]}</Text>
                <Text style={[styles.dayHours, !h && { color: colors.rougeFonce }]}>{hoursLabel(h)}</Text>
              </Pressable>
              <Toggle
                label={`${DAY_LABELS[i]} ouvert`}
                value={!!h}
                onChange={(open) => { setCopied(false); put(i, () => (open ? { open: 11, close: 23 } : null)); }}
              />
            </View>
          );
        })}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Copier le lundi sur tous les jours" onPress={() => { onChange((all) => copyMonday({ hours: all }).hours); setCopied(true); }} style={styles.copy}>
        <Text style={vendorText.link}>Copier le lundi sur tous les jours</Text>
      </Pressable>
      {copied && <Text accessibilityRole="alert" style={styles.help}>Tous les jours sont maintenant comme le lundi.</Text>}

      {editing !== null && day && (
        <Sheet visible onClose={() => setEditing(null)}>
          <SheetHead title={DAY_LABELS[editing]} onClose={() => setEditing(null)} />
          <Stepper label="Ouverture" value={day.open} onChange={(open) => put(editing, (d) => dayHours(open, d?.close ?? 23))} />
          <Stepper label="Fermeture" value={day.close} onChange={(close) => put(editing, (d) => dayHours(d?.open ?? 11, close))} />
          <Text style={sheetText.body}>
            {hoursLabel(day)}
            {day.close > 24 && day.close - day.open < 24 ? ' (ferme le lendemain)' : ''}
          </Text>
          <Btn label="Terminé" block onPress={() => setEditing(null)} />
        </Sheet>
      )}
    </>
  );
}

function Stepper({ label, value, onChange }: { label: string; value: number; onChange: (next: number) => void }) {
  const shown = value % 24 === 0 ? 'minuit' : `${value % 24} h`;
  return (
    <View style={styles.stepper}>
      <Text style={styles.dayName}>{label}</Text>
      <View style={styles.controls}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${label} : une heure plus tôt`} onPress={() => onChange(value - 1)} style={styles.step}>
          <Icon name="minus" />
        </Pressable>
        <Text accessibilityLabel={`${label} : ${shown}`} style={styles.value}>{shown}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`${label} : une heure plus tard`} onPress={() => onChange(value + 1)} style={styles.step}>
          <Icon name="plus" />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  help: { fontFamily: fonts.textSemi, fontSize: 14, color: colors.taupe },
  card: { backgroundColor: colors.blanc, borderRadius: 24, paddingHorizontal: 16, paddingVertical: 4, boxShadow: '0px 4px 14px rgba(58,26,20,0.08)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60 },
  line: { borderBottomWidth: 1, borderBottomColor: '#F4EDE0' },
  day: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  dayName: { fontFamily: fonts.display, fontSize: 17, color: colors.brun },
  dayHours: { fontFamily: fonts.textSemi, fontSize: 15, color: colors.brun, textDecorationLine: 'underline', textDecorationColor: colors.sable },
  copy: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  step: { width: 48, height: 48, borderRadius: 99, backgroundColor: colors.blanc, borderWidth: 2, borderColor: colors.sable, alignItems: 'center', justifyContent: 'center' },
  value: { minWidth: 64, textAlign: 'center', fontFamily: fonts.display, fontSize: 20, color: colors.brun },
});
