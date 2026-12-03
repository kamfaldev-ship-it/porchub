import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { UserRow } from '@/admin/api';
import { download, lastSeen, num, plural, shortDate, toCsv } from '@/admin/format';
import { useAdmin, useLoad } from '@/admin/session';
import { Avatar, Button, Column, Empty, Failed, Page, Pagination, Pill, SearchBox, Select, T, Table } from '@/admin/ui';
import { COMMUNES } from '@/state/preferences';
import { colors, fonts } from '@/ui/theme';

type Filters = { q: string; commune: string; activity: string; reviews: string; status: string };
const EMPTY: Filters = { q: '', commune: 'all', activity: 'all', reviews: 'all', status: 'all' };
const PER_PAGE = 12;
const DAY = 86400000;

const fold = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function matches(u: UserRow, f: Filters, now: number) {
  const q = fold(f.q.trim());
  // Recherche par prénom ou par chiffres visibles du numéro (les autres restent masqués).
  if (q && !fold(u.name).includes(q) && !u.phone.replace(/\D/g, '').includes(q.replace(/\D/g, '') || '§')) return false;
  if (f.commune !== 'all' && u.commune !== f.commune) return false;
  const seen = u.last_seen ? now - Date.parse(u.last_seen) : Infinity;
  if (f.activity === '7' && seen > 7 * DAY) return false;
  if (f.activity === '30' && seen > 30 * DAY) return false;
  if (f.activity === 'old' && seen <= 30 * DAY) return false;
  if (f.reviews === 'with' && !u.reviews) return false;
  if (f.reviews === 'without' && u.reviews) return false;
  if (f.status === 'suspended' && !u.suspended) return false;
  if (f.status === 'vendor' && !u.vendor) return false;
  if (f.status === 'team' && !u.team) return false;
  if (f.status === 'active' && u.suspended) return false;
  return true;
}

/** 08 · Utilisateurs · Liste */
export default function Utilisateurs() {
  const { api } = useAdmin();
  const { data, error, loading, reload } = useLoad(() => api.users(), 'utilisateurs');
  const [f, setF] = useState<Filters>(EMPTY);
  const [page, setPage] = useState(1);
  const [now] = useState(() => Date.now());
  const set = (patch: Partial<Filters>) => {
    setF((x) => ({ ...x, ...patch }));
    setPage(1);
  };
  const users = useMemo(() => data ?? [], [data]);
  const rows = useMemo(() => users.filter((u) => matches(u, f, now)), [users, f, now]);
  const active = users.filter((u) => u.last_seen && now - Date.parse(u.last_seen) <= 7 * DAY).length;
  const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  const shown = rows.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  const exportCsv = () =>
    download(
      `porchub-utilisateurs-${new Date().toISOString().slice(0, 10)}.csv`,
      toCsv([
        ['Utilisateur', 'Téléphone (masqué)', 'Commune', 'Inscrit le', 'Dernière activité', 'Avis', 'Statut'],
        ...rows.map((u) => [u.name, u.phone, u.commune, shortDate(u.created_at), lastSeen(u.last_seen, now), u.reviews, u.suspended ? 'Suspendu' : u.team ? 'Équipe' : u.vendor ? 'Vendeur' : 'Client']),
      ]),
    );

  if (error) return <Page title="Utilisateurs"><Failed error={error} onRetry={reload} /></Page>;

  const columns: Column<UserRow>[] = [
    {
      key: 'name', label: 'Utilisateur', flex: 2,
      render: (u) => (
        <View style={st.name}>
          <Avatar name={u.name} size={36} />
          <Text style={T.body} numberOfLines={1}>{u.name}</Text>
          {u.suspended && <Pill label="Suspendu" tone="red" />}
          {u.team && <Pill label="Équipe" tone="dark" dot={false} />}
          {u.vendor && <Pill label="Vendeur" dot={false} />}
        </View>
      ),
    },
    { key: 'phone', label: 'Téléphone', flex: 1.3, render: (u) => <Text style={st.cell}>{u.phone || '–'}</Text> },
    { key: 'commune', label: 'Commune', flex: 1.1, render: (u) => <Text style={st.cell}>{u.commune || '–'}</Text> },
    { key: 'created', label: 'Inscrit le', flex: 1, render: (u) => <Text style={st.cell}>{shortDate(u.created_at, now)}</Text> },
    { key: 'seen', label: 'Dernière activité', flex: 1.2, render: (u) => <Text style={st.cell}>{lastSeen(u.last_seen, now)}</Text> },
    { key: 'reviews', label: 'Avis', flex: 0.6, render: (u) => <Text style={st.cell}>{u.reviews}</Text> },
  ];

  return (
    <Page title="Utilisateurs" subtitle={loading && !data ? 'Chargement…' : `${plural(users.length, 'inscrit')} · ${num(active)} actif${active > 1 ? 's' : ''} sur 7 jours`} actions={<Button label="Exporter en CSV" icon="download" disabled={!rows.length} onPress={exportCsv} />}>
      <View style={st.filters}>
        <SearchBox value={f.q} onChange={(q) => set({ q })} placeholder="Prénom ou numéro partiel" width={260} />
        <Select label="Commune" value={f.commune} onChange={(commune) => set({ commune })} options={[{ value: 'all', label: 'Toutes' }, ...COMMUNES.map((c) => ({ value: c, label: c }))]} />
        <Select label="Activité" value={f.activity} onChange={(activity) => set({ activity })} options={[{ value: 'all', label: 'Toutes' }, { value: '7', label: '7 derniers jours' }, { value: '30', label: '30 derniers jours' }, { value: 'old', label: 'Plus de 30 jours' }]} />
        <Select label="Avis" value={f.reviews} onChange={(reviews) => set({ reviews })} options={[{ value: 'all', label: 'Tous' }, { value: 'with', label: 'Avec avis' }, { value: 'without', label: 'Sans avis' }]} />
        <Select label="Statut" value={f.status} onChange={(status) => set({ status })} options={[{ value: 'all', label: 'Tous' }, { value: 'active', label: 'Actifs' }, { value: 'suspended', label: 'Suspendus' }, { value: 'vendor', label: 'Vendeurs' }, { value: 'team', label: 'Équipe' }]} />
      </View>
      {data && !rows.length ? (
        <Empty title="Aucun utilisateur ne correspond." text="Essaie un autre mot ou retire un filtre.">
          <Button label="Effacer les filtres" icon="x" kind="primary" onPress={() => set(EMPTY)} />
        </Empty>
      ) : (
        <>
          <Table columns={columns} rows={shown} loading={loading && !data} rowKey={(u) => u.id} rowLabel={(u) => u.name} onRowPress={(u) => router.push({ pathname: '/admin/utilisateurs/[id]', params: { id: u.id } })} />
          {data && <Pagination page={page} pages={pages} onPage={setPage} summary={`${(page - 1) * PER_PAGE + 1} à ${Math.min(page * PER_PAGE, rows.length)} sur ${num(rows.length)}`} />}
        </>
      )}
    </Page>
  );
}

const st = StyleSheet.create({
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  name: { flexDirection: 'row', alignItems: 'center', gap: 12, flexShrink: 1 },
  cell: { fontFamily: fonts.textSemi, fontSize: 15, color: colors.brun },
});
