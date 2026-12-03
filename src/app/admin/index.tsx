import { Href, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Polyline, Text as SvgText } from 'react-native-svg';
import { Dashboard } from '@/admin/api';
import { ago, num, percent } from '@/admin/format';
import { useAdmin, useLoad } from '@/admin/session';
import { A, Bone, Card, Failed, Kpi, Page, Segmented, styles as ui, T } from '@/admin/ui';
import { Icon } from '@/ui/Icon';
import { colors, fonts } from '@/ui/theme';

const PERIODS = [
  { value: 7, label: '7 jours' },
  { value: 30, label: '30 jours' },
  { value: 90, label: '3 mois' },
];

/** 02 · Tableau de bord */
export default function TableauDeBord() {
  const { api, refresh } = useAdmin();
  const [days, setDays] = useState(7);
  const { data, error, loading, reload, at } = useLoad(() => api.dashboard(days), `tableau-${days}`);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  const d = `${days} j`;

  if (error)
    return (
      <Page title="Tableau de bord">
        <Failed error={error} onRetry={() => { reload(); void refresh(); }} />
      </Page>
    );

  return (
    <Page
      title="Tableau de bord"
      subtitle={at ? `Vue d’ensemble de PorcHub · mis à jour ${ago(new Date(at).toISOString(), Math.max(now, at))}` : 'Vue d’ensemble de PorcHub · chargement…'}
      actions={<Segmented label="Période" value={days} options={PERIODS} onChange={setDays} />}>
      <View style={{ flexDirection: 'row', gap: 20, alignItems: 'flex-start' }}>
        <View style={{ flex: 1, minWidth: 0, gap: 20 }}>
          {!data || loading ? (
            <Skeleton />
          ) : (
            <>
              <View style={s.kpis}>
                <Kpi label="Restaurants inscrits" value={num(data.spots)} delta={data.spots_new ? `+${data.spots_new}` : null} source={`Source : inscriptions vendeurs · ${d}`} onPress={() => go('/admin/restaurants')} />
                <Kpi label="Restaurants en ligne" value={num(data.active)} delta={data.active_new ? `+${data.active_new}` : null} source={`Source : fiches visibles sur la carte · ${d}`} onPress={() => go('/admin/restaurants?statut=active')} />
                <Kpi label="Utilisateurs inscrits" value={num(data.users)} delta={data.users_new ? `+${data.users_new}` : null} source={`Source : comptes créés · ${d}`} onPress={() => go('/admin/utilisateurs')} />
                <Kpi label="Utilisateurs actifs" value={num(data.users_active)} source={`Source : dernière connexion · ${d}`} />
              </View>
              <View style={s.kpis}>
                <Kpi label="Vidéos publiées" value={num(data.videos)} delta={data.videos_new ? `+${data.videos_new}` : null} source={`Source : modération · ${d}`} />
                <Kpi label="Avis publiés" value={num(data.reviews)} delta={data.reviews_new ? `+${data.reviews_new}` : null} source={`Source : avis clients · ${d}`} />
                <Kpi label="Appels et itinéraires" value={num(data.contacts)} delta={percent(data.contacts, data.contacts_before)} source={`Source : boutons de la fiche · ${d}`} />
                <Kpi dark label="Vues des fiches" value={num(data.views)} delta={percent(data.views, data.views_before)} source={`Source : fiches ouvertes · ${d}`} />
              </View>
              <Chart data={data} />
            </>
          )}
        </View>
        <View style={{ width: 360, gap: 20 }}>
          <Todo data={data} />
          <Card title="Top 5 des spots">
            <Text style={[T.small, { marginTop: -10, marginBottom: 8 }]}>Source : vues et appels · {d}</Text>
            {data?.top.length ? (
              data.top.map((t, i) => (
                <Pressable key={t.id} accessibilityRole="link" accessibilityLabel={`${i + 1}. ${t.name}`} onPress={() => go(`/admin/restaurants/${t.id}`)} style={[s.line, i === data.top.length - 1 && { borderBottomWidth: 0 }]}>
                  <Text style={s.rank}>{i + 1}</Text>
                  <Text style={[T.body, { flex: 1 }]} numberOfLines={1}>
                    {t.name}
                  </Text>
                  <Text style={[T.body, { fontSize: 14, color: colors.brunDoux }]}>
                    {num(t.views)} vues · {num(t.calls)} appels
                  </Text>
                </Pressable>
              ))
            ) : (
              <Text style={T.sub}>{data ? 'Aucune visite enregistrée sur la période.' : ' '}</Text>
            )}
          </Card>
          <Card title="Dernières inscriptions">
            {data?.latest.map((l, i) => (
              <Pressable key={`${l.kind}-${l.id}`} accessibilityRole="link" accessibilityLabel={l.name} onPress={() => go(l.kind === 'spot' ? `/admin/restaurants/${l.id}` : `/admin/utilisateurs/${l.id}`)} style={[s.line, i === data.latest.length - 1 && { borderBottomWidth: 0 }]}>
                <Icon name={l.kind === 'spot' ? 'home' : 'user'} size={18} color={colors.orangeFonce} />
                <View style={{ flex: 1 }}>
                  <Text style={T.body} numberOfLines={1}>
                    {l.name}
                  </Text>
                  <Text style={T.small}>{l.kind === 'spot' ? `Restaurant · ${l.commune}` : 'Utilisateur'}</Text>
                </View>
                <Text style={T.small}>{ago(l.at, now)}</Text>
              </Pressable>
            ))}
          </Card>
        </View>
      </View>
    </Page>
  );
}

const go = (path: string) => router.push(path as Href);

function Todo({ data }: { data?: Dashboard }) {
  const { me } = useAdmin();
  const t = data?.todo ?? me?.todo;
  const rows = t
    ? [
        { label: 'Restaurants à valider', n: t.spots, path: '/admin/restaurants?statut=pending' },
        { label: 'Changements de nom', n: t.identities, path: '/admin/restaurants?statut=identity' },
        { label: 'Vidéos à modérer', n: t.videos, path: '/admin/contenus?onglet=videos' },
        { label: 'Avis à vérifier', n: t.reviews, path: '/admin/contenus?onglet=avis' },
        { label: 'Signalements', n: t.reports, path: '/admin/contenus?onglet=signalements' },
      ]
    : [];
  return (
    <Card title="À traiter">
      {rows.map((r, i) => (
        <Pressable key={r.label} accessibilityRole="link" accessibilityLabel={`${r.label} : ${r.n}`} onPress={() => go(r.path)} style={[s.todo, i === rows.length - 1 && { borderBottomWidth: 0 }]}>
          <Text style={[T.body, { flex: 1, fontSize: 16 }]}>{r.label}</Text>
          <View style={[s.todoCount, !r.n && { backgroundColor: A.soft }]}>
            <Text style={{ fontFamily: fonts.display, fontSize: 18, color: colors.brun }}>{r.n}</Text>
          </View>
          <Icon name="chev-r" size={18} color={colors.brun} />
        </Pressable>
      ))}
    </Card>
  );
}

/** Inscriptions cumulées sur la période : restaurants (orange) et utilisateurs (brun). */
function Chart({ data }: { data: Dashboard }) {
  const [w, setW] = useState(0);
  const h = 190;
  const pad = { l: 36, r: 8, t: 10, b: 28 };
  const sum = (key: 'spots' | 'users') => data.series.reduce<number[]>((acc, p) => [...acc, (acc.at(-1) ?? 0) + p[key]], []);
  const spots = sum('spots');
  const users = sum('users');
  const max = Math.max(1, ...spots, ...users);
  const n = data.series.length;
  const x = (i: number) => pad.l + (n <= 1 ? 0 : (i / (n - 1)) * (w - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - v / max) * (h - pad.t - pad.b);
  const points = (vals: number[]) => vals.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  const ticks = Array.from({ length: Math.min(n, 8) }, (_, k) => Math.round((k * (n - 1)) / Math.max(1, Math.min(n, 8) - 1)));
  const label = (day: string) => {
    const [, m, dd] = day.split('-');
    return `${Number(dd)}/${m}`;
  };
  return (
    <Card title="Inscriptions" right={
      <View style={ui.row10}>
        <Legend color={colors.orange} label="Restaurants" />
        <Legend color={colors.brun} label="Utilisateurs" />
      </View>
    }>
      <Text style={[T.small, { marginTop: -10 }]}>Source : comptes créés, cumulés sur la période · {num(spots.at(-1) ?? 0)} restaurants, {num(users.at(-1) ?? 0)} utilisateurs</Text>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: h, marginTop: 10 }} accessibilityLabel="Courbe des inscriptions">
        {w > 0 && (
          <Svg width={w} height={h}>
            {[0, 0.5, 1].map((f) => (
              <Line key={f} x1={pad.l} x2={w - pad.r} y1={y(max * f)} y2={y(max * f)} stroke={A.line} strokeWidth={1} />
            ))}
            {[0, max].map((v) => (
              <SvgText key={v} x={pad.l - 8} y={y(v) + 4} fontSize={12} fill={colors.taupe} textAnchor="end">
                {String(v)}
              </SvgText>
            ))}
            <Polyline points={points(users)} fill="none" stroke={colors.brun} strokeWidth={3} strokeLinejoin="round" />
            <Polyline points={points(spots)} fill="none" stroke={colors.orange} strokeWidth={3} strokeLinejoin="round" />
            {[...new Set(ticks)].map((i) => (
              <SvgText key={i} x={x(i)} y={h - 6} fontSize={12} fill={colors.brunDoux} textAnchor="middle">
                {label(data.series[i].day)}
              </SvgText>
            ))}
          </Svg>
        )}
      </View>
    </Card>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 14, height: 4, borderRadius: 2, backgroundColor: color }} />
      <Text style={[T.body, { fontSize: 14 }]}>{label}</Text>
    </View>
  );
}

/** 13 · Chargement */
function Skeleton() {
  return (
    <>
      {[0, 1].map((r) => (
        <View key={r} style={s.kpis} accessibilityLabel="Chargement">
          {[0, 1, 2, 3].map((k) => (
            <View key={k} style={[ui.kpi, { gap: 12 }]}>
              <Bone w="70%" />
              <Bone w={80} h={30} />
              <Bone w="90%" h={10} />
            </View>
          ))}
        </View>
      ))}
      <View style={[ui.card, { height: 280, gap: 14 }]}>
        <Bone w={140} h={20} />
        <Bone w="100%" h={200} />
      </View>
    </>
  );
}

const s = StyleSheet.create({
  kpis: { flexDirection: 'row', gap: 14 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, borderBottomWidth: 1, borderBottomColor: A.line },
  rank: { width: 18, fontFamily: fonts.display, fontSize: 15, color: colors.orangeFonce },
  todo: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, borderBottomWidth: 1, borderBottomColor: A.line },
  todoCount: { minWidth: 44, height: 44, borderRadius: 99, backgroundColor: colors.peche, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
});
