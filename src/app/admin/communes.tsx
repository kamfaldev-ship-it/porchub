import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Path, RadialGradient, Stop, Text as SvgText } from 'react-native-svg';
import { CommuneRow } from '@/admin/api';
import { num } from '@/admin/format';
import { useAdmin, useLoad } from '@/admin/session';
import { A, Bone, Card, Failed, Page, Pill, Segmented, T } from '@/admin/ui';
import { COMMUNE_CENTERS } from '@/data/spots';
import { Icon } from '@/ui/Icon';
import { colors, fonts } from '@/ui/theme';

type Measure = 'spots' | 'views';
const W = 390;
const H = 590;

/** Position d'une commune dans le dessin (nord en haut). */
function place(commune: string) {
  const c = COMMUNE_CENTERS[commune];
  const [lat0, lat1, lon0, lon1] = [5.23, 5.44, -4.1, -3.9];
  return { x: 24 + ((c.longitude - lon0) / (lon1 - lon0)) * (W - 48), y: 30 + ((lat1 - c.latitude) / (lat1 - lat0)) * (H - 70) };
}

/** 11 · Communes · Carte et densité */
export default function Communes() {
  const { api } = useAdmin();
  const { data, error, reload } = useLoad(() => api.communes(), 'communes');
  const [measure, setMeasure] = useState<Measure>('spots');
  if (error) return <Page title="Communes"><Failed error={error} onRetry={reload} /></Page>;

  const min = data?.density_min ?? 5;
  const rows = [...(data?.rows ?? [])].sort((a, b) => b.real - a.real || b.views - a.views || a.commune.localeCompare(b.commune));
  const below = rows.filter((r) => r.real < min);
  const tests = rows.reduce((n, r) => n + r.spots - r.real, 0);

  return (
    <Page title="Communes" subtitle="Où recruter les prochains restaurants">
      <View style={{ flexDirection: 'row', gap: 20, alignItems: 'flex-start' }}>
        <Card style={{ width: 420, gap: 12 }}>
          <Segmented label="Mesure affichée" value={measure} onChange={setMeasure} options={[{ value: 'spots', label: 'Restaurants' }, { value: 'views', label: 'Vues 7 j' }]} />
          {data ? <DensityMap rows={rows} measure={measure} /> : <Bone w="100%" h={H} />}
          <Text style={T.small}>Source : restaurants en ligne (hors spots d’essai) et fiches ouvertes · mise à jour à l’ouverture de la page</Text>
        </Card>
        <View style={{ flex: 1, minWidth: 0, gap: 20 }}>
          {data && (
            <View style={st.alert}>
              <Icon name="info" size={20} color={colors.orangeFonce} />
              <Text style={[T.body, { flex: 1, lineHeight: 22 }]}>
                Densité minimale : <Text style={{ fontFamily: fonts.textBold }}>{min} restaurants par commune</Text>.{' '}
                {below.length ? `${below.length} commune${below.length > 1 ? 's sont' : ' est'} sous le seuil : ${below.map((r) => r.commune).join(', ')}.` : 'Toutes les communes l’atteignent.'}
                {tests ? ` Les ${tests} spots d’essai ne comptent pas.` : ''}
              </Text>
            </View>
          )}
          <View style={st.table}>
            <View style={[st.tr, { backgroundColor: A.field }]}>
              {['Commune', 'En ligne', 'Couverture', 'En attente', 'Vues 7 j', 'Densité'].map((h, i) => (
                <Text key={h} style={[T.th, { flex: FLEX[i] }]}>{h}</Text>
              ))}
            </View>
            {data
              ? rows.map((r) => <Row key={r.commune} row={r} min={min} />)
              : Array.from({ length: 10 }, (_, i) => (
                  <View key={i} style={st.tr}>
                    <Bone w="60%" />
                  </View>
                ))}
          </View>
        </View>
      </View>
    </Page>
  );
}

const FLEX = [1.3, 0.8, 1.6, 0.9, 0.8, 1.2];

function Row({ row, min }: { row: CommuneRow; min: number }) {
  const ratio = Math.min(1, row.real / min);
  const ok = row.real >= min;
  return (
    <View style={st.tr} accessibilityLabel={`${row.commune} : ${row.real} restaurants en ligne`}>
      <Text style={[T.body, { flex: FLEX[0] }]}>{row.commune}</Text>
      <Text style={[T.body, { flex: FLEX[1] }]}>{row.real}</Text>
      <View style={{ flex: FLEX[2], flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 12 }}>
        <View style={st.bar}>
          <View style={[st.fill, { width: `${ratio * 100}%` }]} />
        </View>
        <Text style={[T.body, { fontSize: 14, width: 44 }]}>{Math.round(ratio * 100)} %</Text>
      </View>
      <Text style={[T.body, { flex: FLEX[3] }]}>{row.pending}</Text>
      <Text style={[T.body, { flex: FLEX[4] }]}>{num(row.views)}</Text>
      <View style={{ flex: FLEX[5] }}>
        <Pill label={ok ? 'Seuil atteint' : 'À recruter'} tone={ok ? 'green' : 'orange'} />
      </View>
    </View>
  );
}

/** Dessin simplifié d'Abidjan : une bulle par commune, d'autant plus grande que la valeur est forte. */
function DensityMap({ rows, measure }: { rows: CommuneRow[]; measure: Measure }) {
  const value = (r: CommuneRow) => (measure === 'spots' ? r.real : r.views);
  const max = Math.max(1, ...rows.map(value));
  return (
    <View style={st.map} accessibilityLabel={`Carte : ${rows.map((r) => `${r.commune} ${value(r)}`).join(', ')}`}>
      <Svg width={W} height={H}>
        <Defs>
          <RadialGradient id="glow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#F96A1B" stopOpacity="0.85" />
            <Stop offset="0.6" stopColor="#FF8A55" stopOpacity="0.45" />
            <Stop offset="1" stopColor="#FF8A55" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        {/* Routes et lagune Ébrié */}
        <Path d={`M 70 0 C 90 160 80 320 120 ${H}`} stroke="#FFFFFF" strokeWidth={9} fill="none" opacity={0.8} />
        <Path d={`M 220 0 C 210 140 230 300 200 ${H}`} stroke="#FFFFFF" strokeWidth={9} fill="none" opacity={0.8} />
        <Path d={`M 0 150 C 120 130 260 160 ${W} 140`} stroke="#FFFFFF" strokeWidth={9} fill="none" opacity={0.8} />
        <Path d={`M 0 330 C 80 300 160 360 240 330 S ${W} 300 ${W} 320 L ${W} 400 C 300 380 220 420 140 400 S 40 380 0 410 Z`} fill={colors.lagune} />
        {rows.map((r) => {
          const { x, y } = place(r.commune);
          const v = value(r);
          const radius = 22 + (v / max) * 30;
          return (
            <Circle key={`g-${r.commune}`} cx={x} cy={y} r={radius} fill="url(#glow)" />
          );
        })}
        {rows.map((r) => {
          const { x, y } = place(r.commune);
          return (
            <SvgText key={`t-${r.commune}`} x={x} y={y + 4} textAnchor="middle" fontSize={11} fontWeight="700" fill={colors.brun}>
              {r.commune}
            </SvgText>
          );
        })}
        {rows.map((r) => {
          const { x, y } = place(r.commune);
          return (
            <SvgText key={`n-${r.commune}`} x={x} y={y - 10} textAnchor="middle" fontSize={16} fontWeight="700" fill={colors.brun}>
              {num(value(r))}
            </SvgText>
          );
        })}
      </Svg>
    </View>
  );
}

const st = StyleSheet.create({
  map: { width: W, height: H, borderRadius: 18, overflow: 'hidden', backgroundColor: '#F3EAD8', alignSelf: 'center' },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: A.orangeBg, borderRadius: 20, borderWidth: 1, borderColor: colors.peche, padding: 18 },
  table: { backgroundColor: colors.blanc, borderWidth: 1, borderColor: A.line, borderRadius: 20, overflow: 'hidden' },
  tr: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: A.line },
  bar: { flex: 1, height: 8, borderRadius: 99, backgroundColor: A.soft, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 99, backgroundColor: colors.orange },
});
