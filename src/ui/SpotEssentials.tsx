import { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { averagePlatPrice, menuOf, menuSections, noteOf, weekHours } from '@/data/details';
import { formatPrice, TYPE_LABELS } from '@/data/logic';
import type { Spot } from '@/data/spots';
import { Icon } from './Icon';
import { colors, fonts } from './theme';

/** Ce que le client veut voir en ouvrant la fiche, sans rien toucher : prix, offre, plat phare, menu complet, horaires. */
export function SpotEssentials({ spot, now }: { spot: Spot; now: Date }) {
  const average = averagePlatPrice(spot);
  const star = spot.dishes[0];
  const services = [spot.delivery && 'Livraison', spot.takeaway && 'À emporter', ...spot.equipments].filter((x): x is string => !!x);
  return (
    <View style={{ gap: 14 }}>
      <Panel title="L’essentiel">
        <Text style={styles.type}>{TYPE_LABELS[spot.type]}</Text>
        <View style={styles.prices}>
          <View style={styles.price}>
            <Text style={styles.priceLabel}>Prix</Text>
            <Text accessibilityLabel={`Prix de ${spot.priceMin} à ${spot.priceMax} francs`} style={styles.priceValue}>{formatPrice(spot.priceMin)} – {formatPrice(spot.priceMax)} F</Text>
          </View>
          {average !== null && (
            <View style={styles.price}>
              <Text style={styles.priceLabel}>Prix moyen d’un plat</Text>
              <Text accessibilityLabel={`Prix moyen d’un plat : environ ${average} francs`} style={styles.priceValue}>≈ {formatPrice(average)} F</Text>
            </View>
          )}
        </View>
        {services.length > 0 && (
          <View style={styles.chips}>
            {services.map((s) => (
              <View key={s} style={styles.chip}><Text style={styles.chipText}>{s}</Text></View>
            ))}
          </View>
        )}
      </Panel>

      {star && (
        <View accessible accessibilityLabel={`Plat phare : ${star.name}, ${star.price} francs`} style={styles.star}>
          <Icon name="star" size={26} filled color="#F5B82E" />
          <View style={{ flex: 1 }}>
            <Text style={styles.starKicker}>Plat phare</Text>
            <Text style={styles.starName}>{star.name}</Text>
            {!!noteOf(spot, star.name) && <Text style={styles.note}>{noteOf(spot, star.name)}</Text>}
          </View>
          <Text style={styles.starPrice}>{formatPrice(star.price)} F</Text>
        </View>
      )}

      <MenuPanel spot={spot} />
      <HoursPanel spot={spot} now={now} />
    </View>
  );
}

export function MenuPanel({ spot }: { spot: Spot }) {
  const sections = menuSections(menuOf(spot));
  return (
    <Panel title="Menu et prix">
      {sections.length === 0 && <Text style={styles.info}>Pas encore de menu. Prix : de {formatPrice(spot.priceMin)} à {formatPrice(spot.priceMax)} F.</Text>}
      {sections.map((section, n, all) => (
        <View key={section.kind}>
          {all.length > 1 && <Text accessibilityRole="header" style={[styles.kind, n > 0 && { marginTop: 12 }]}>{section.title}</Text>}
          {section.items.map((item, i) => (
            <View key={`${i}-${item.name}`} accessible style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cell}>{item.name}</Text>
                {!!item.note && <Text style={styles.note}>{item.note}</Text>}
              </View>
              <Text style={styles.rowPrice}>{formatPrice(item.price)} F</Text>
            </View>
          ))}
        </View>
      ))}
    </Panel>
  );
}

export function HoursPanel({ spot, now }: { spot: Spot; now: Date }) {
  return (
    <Panel title="Horaires">
      {weekHours(spot, now).map((d) => (
        <View key={d.day} accessible style={[styles.row, d.today && styles.today]}>
          <Text style={[styles.cell, d.today && styles.todayText]}>{d.day}{d.today ? " · aujourd'hui" : ''}</Text>
          <Text style={[styles.cell, d.closed && { color: colors.rougeFonce }, d.today && !d.closed && styles.todayText]}>{d.label}</Text>
        </View>
      ))}
    </Panel>
  );
}

export const Panel = ({ title, children }: { title: string; children: ReactNode }) => (
  <View style={styles.panel}>
    <Text accessibilityRole="header" style={styles.panelTitle}>{title}</Text>
    {children}
  </View>
);

const styles = StyleSheet.create({
  panel: { backgroundColor: colors.blanc, borderRadius: 24, padding: 18, boxShadow: '0px 4px 14px rgba(58,26,20,0.08)' },
  panelTitle: { fontFamily: fonts.display, fontSize: 20, color: colors.brun, marginBottom: 8 },
  type: { fontFamily: fonts.textBold, fontSize: 13, letterSpacing: 1, textTransform: 'uppercase', color: colors.orangeFonce, marginBottom: 10 },
  prices: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  price: { flexGrow: 1, flexBasis: '45%', backgroundColor: colors.peche, borderRadius: 18, padding: 12 },
  priceLabel: { fontFamily: fonts.textSemi, fontSize: 13, color: colors.brunDoux },
  priceValue: { fontFamily: fonts.display, fontSize: 20, color: colors.brun },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  chip: { backgroundColor: '#F1E9DA', borderRadius: 99, paddingVertical: 6, paddingHorizontal: 12 },
  chipText: { fontFamily: fonts.textBold, fontSize: 13, color: colors.brun },
  star: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.brun, borderRadius: 24, padding: 16 },
  starKicker: { fontFamily: fonts.textBold, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase', color: colors.orangeClair },
  starName: { fontFamily: fonts.display, fontSize: 20, color: colors.creme },
  starPrice: { fontFamily: fonts.display, fontSize: 20, color: colors.creme },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: '#F4EDE0' },
  today: { backgroundColor: '#E3F4E8', borderRadius: 12, paddingHorizontal: 10, marginHorizontal: -10 },
  todayText: { color: '#1F6E3F', fontFamily: fonts.textBold },
  cell: { fontFamily: fonts.textSemi, fontSize: 15, color: colors.brun },
  rowPrice: { fontFamily: fonts.display, fontSize: 15, color: colors.brun },
  kind: { fontFamily: fonts.textBold, fontSize: 13, letterSpacing: 1, textTransform: 'uppercase', color: colors.orangeFonce, paddingBottom: 2 },
  note: { fontFamily: fonts.textSemi, fontSize: 13, color: colors.taupe },
  info: { fontFamily: fonts.textSemi, fontSize: 15, lineHeight: 24, color: colors.brunDoux },
});
