import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { can, SpotRow } from '@/admin/api';
import { download, num, plural, shortDate, SPOT_TYPES, toCsv } from '@/admin/format';
import { useAdmin, useLoad } from '@/admin/session';
import { SpotThumb } from '@/admin/SpotThumb';
import { A, Button, Chips, Column, Empty, Failed, Page, Pagination, Pill, ReasonDialog, ReasonRequest, SearchBox, Select, SPOT_STATUS, SuccessToast, T, Table, useNotice } from '@/admin/ui';
import { COMMUNES } from '@/state/preferences';
import { Icon } from '@/ui/Icon';
import { colors, fonts } from '@/ui/theme';

type Status = 'all' | 'pending' | 'active' | 'refused' | 'suspended' | 'novideo' | 'identity';
type Filters = { q: string; commune: string; type: string; rating: string; video: string; status: Status };
const EMPTY: Filters = { q: '', commune: 'all', type: 'all', rating: 'all', video: 'all', status: 'all' };
const PER_PAGE = 10;
const STATUSES: Status[] = ['all', 'pending', 'active', 'refused', 'suspended', 'novideo', 'identity'];

const fold = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function matches(s: SpotRow, f: Filters) {
  const q = fold(f.q.trim());
  if (q && !fold(`${s.name} ${s.commune}`).includes(q)) return false;
  if (f.commune !== 'all' && s.commune !== f.commune) return false;
  if (f.type !== 'all' && s.type !== f.type) return false;
  if (f.rating === 'good' && !(s.reviews > 0 && s.rating >= 4)) return false;
  if (f.rating === 'low' && !(s.reviews > 0 && s.rating < 3)) return false;
  if (f.rating === 'none' && s.reviews > 0) return false;
  if (f.video === 'with' && !s.videos) return false;
  if (f.video === 'without' && s.videos) return false;
  if (f.status === 'novideo') return !s.videos;
  if (f.status === 'identity') return s.identity;
  return f.status === 'all' || s.status === f.status;
}

/** 03 · Restaurants (13 chargement, 14 aucun résultat, 18 sélection multiple) */
export default function Restaurants() {
  const params = useLocalSearchParams<{ statut?: string }>();
  const initial = STATUSES.includes(params.statut as Status) ? (params.statut as Status) : 'all';
  // Un lien « à valider » (cloche, tableau de bord) repart de filtres neufs.
  return <RestaurantList key={initial} initial={initial} />;
}

function RestaurantList({ initial }: { initial: Status }) {
  const { api, me, refresh } = useAdmin();
  const { data, error, loading, reload } = useLoad(() => api.spots(), 'restaurants');
  const [f, setF] = useState<Filters>({ ...EMPTY, status: initial });
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [reason, setReason] = useState<ReasonRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const toast = useNotice();
  const moderator = can(me?.role, 'moderator');

  const set = (patch: Partial<Filters>) => {
    setF((x) => ({ ...x, ...patch }));
    setPage(1);
  };

  const spots = useMemo(() => data ?? [], [data]);
  const rows = useMemo(() => spots.filter((s) => matches(s, f)), [spots, f]);
  const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  const shown = rows.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const count = (status: Status) => spots.filter((s) => matches(s, { ...EMPTY, status })).length;
  const pending = count('pending');
  const picked = spots.filter((s) => selected.has(s.id));

  const exportCsv = (list: SpotRow[]) =>
    download(
      `porchub-restaurants-${new Date().toISOString().slice(0, 10)}.csv`,
      toCsv([
        ['Restaurant', 'Commune', 'Type', 'Statut', 'Vidéos', 'Note', 'Avis', 'Vues 7 j', 'Inscrit le', 'Essai'],
        ...list.map((s) => [s.name, s.commune, SPOT_TYPES[s.type] ?? s.type, SPOT_STATUS[s.status].label, s.videos, s.reviews ? s.rating : '', s.reviews, s.views, shortDate(s.created_at), s.is_test ? 'oui' : '']),
      ]),
    );

  const after = (title: string, text: string) => {
    setSelected(new Set());
    toast.show(title, text);
    reload();
    void refresh();
  };

  const validate = async () => {
    const list = picked.filter((s) => s.status !== 'active');
    setBusy(true);
    setProblem(null);
    const failed: string[] = [];
    for (const s of list) await api.validateSpot(s.id, s.submitted_at).catch(() => failed.push(s.name));
    setBusy(false);
    if (failed.length) setProblem(`Non validés (fiche modifiée entre-temps ou erreur) : ${failed.join(', ')}. Ouvre-les pour vérifier.`);
    after(plural(list.length - failed.length, 'restaurant validé', 'restaurants validés'), 'Ils sont visibles sur la carte.');
  };

  const suspend = () =>
    setReason({
      title: `Suspendre ${plural(picked.length, 'restaurant')} ?`,
      text: 'Ils disparaissent de la carte. Chaque vendeur voit le motif dans son application et peut corriger sa fiche.',
      label: 'Motif, visible par les vendeurs',
      confirm: 'Suspendre',
      tone: 'red',
      icon: 'ban',
      presets: ['Adresse fausse', 'Restaurant fermé', 'Informations trompeuses', 'Doublon'],
      run: async (why) => {
        const list = picked.filter((s) => s.status !== 'suspended');
        for (const s of list) await api.suspendSpot(s.id, why);
        after(plural(list.length, 'restaurant suspendu', 'restaurants suspendus'), 'Ils ne sont plus visibles sur la carte.');
      },
    });

  const subtitle = loading && !data ? 'Chargement…' : selected.size ? `${plural(spots.length, 'inscrit')} · ${plural(selected.size, 'sélectionné')}` : rows.length !== spots.length ? plural(rows.length, 'résultat') : `${plural(spots.length, 'inscrit')} · ${num(pending)} en attente de validation`;

  if (error) return <Page title="Restaurants"><Failed error={error} onRetry={reload} /></Page>;

  const columns: Column<SpotRow>[] = [
    {
      key: 'name', label: 'Restaurant', flex: 2.4,
      render: (s) => (
        <View style={st.name}>
          <SpotThumb type={s.type} />
          <Text style={T.body} numberOfLines={1}>{s.name}</Text>
          {s.is_test && <Pill label="Essai" dot={false} />}
          {s.identity && <Icon name="pencil" size={15} color={colors.orangeFonce} />}
        </View>
      ),
    },
    { key: 'commune', label: 'Commune', flex: 1.2, render: (s) => <Text style={st.cell}>{s.commune}</Text> },
    { key: 'status', label: 'Statut', flex: 1.2, render: (s) => <Pill {...SPOT_STATUS[s.status]} /> },
    { key: 'type', label: 'Type', flex: 1, render: (s) => <Text style={st.cell}>{SPOT_TYPES[s.type] ?? s.type}</Text> },
    { key: 'videos', label: 'Vidéos', flex: 0.9, render: (s) => <Text style={st.cell}>{s.videos} vid.{s.videos_pending ? ` +${s.videos_pending}` : ''}</Text> },
    {
      key: 'rating', label: 'Note', flex: 0.8,
      render: (s) => s.reviews ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Icon name="star" size={15} color={A.amber} />
          <Text style={st.cell}>{String(s.rating).replace('.', ',')}</Text>
        </View>
      ) : <Text style={st.cell}>–</Text>,
    },
    { key: 'views', label: 'Vues', flex: 0.8, render: (s) => <Text style={st.cell}>{num(s.views)}</Text> },
    { key: 'date', label: 'Inscrit le', flex: 0.9, render: (s) => <Text style={st.cell}>{shortDate(s.created_at)}</Text> },
  ];

  return (
    <Page title="Restaurants" subtitle={subtitle} actions={<Button label="Exporter en CSV" icon="download" disabled={!rows.length} onPress={() => exportCsv(rows)} />}>
      <View style={st.filters}>
        <SearchBox value={f.q} onChange={(q) => set({ q })} placeholder="Nom ou commune" />
        <Select label="Commune" value={f.commune} onChange={(commune) => set({ commune })} options={[{ value: 'all', label: 'Toutes' }, ...COMMUNES.map((c) => ({ value: c, label: c }))]} />
        <Select label="Statut" value={f.status} onChange={(status) => set({ status })} options={[
          { value: 'all', label: 'Tous' }, { value: 'pending', label: 'En attente' }, { value: 'active', label: 'Actifs' },
          { value: 'refused', label: 'À corriger' }, { value: 'suspended', label: 'Suspendus' }, { value: 'identity', label: 'Changement de nom' },
        ]} />
        <Select label="Type" value={f.type} onChange={(type) => set({ type })} options={[{ value: 'all', label: 'Tous' }, ...Object.entries(SPOT_TYPES).map(([value, label]) => ({ value, label }))]} />
        <Select label="Note" value={f.rating} onChange={(rating) => set({ rating })} options={[{ value: 'all', label: 'Toutes' }, { value: 'good', label: '4 et plus' }, { value: 'low', label: 'Moins de 3' }, { value: 'none', label: 'Sans avis' }]} />
        <Select label="Vidéo" value={f.video} onChange={(video) => set({ video })} options={[{ value: 'all', label: 'Avec ou sans' }, { value: 'with', label: 'Avec vidéo' }, { value: 'without', label: 'Sans vidéo' }]} />
      </View>
      {data && (
        <Chips label="Statut" value={['all', 'pending', 'active', 'suspended', 'novideo', 'identity'].includes(f.status) ? f.status : ('none' as Status)} onChange={(status) => set({ status })} options={[
          { value: 'all', label: `Tous · ${spots.length}` },
          { value: 'pending', label: `En attente · ${pending}` },
          { value: 'active', label: `Actifs · ${count('active')}` },
          { value: 'suspended', label: `Suspendus · ${count('suspended')}` },
          { value: 'novideo', label: `Sans vidéo · ${count('novideo')}` },
          ...(count('identity') ? [{ value: 'identity' as Status, label: `Changement de nom · ${count('identity')}` }] : []),
        ]} />
      )}
      {problem && <Text style={[T.body, { color: colors.rougeFonce }]}>{problem}</Text>}
      {data && !rows.length ? (
        <Empty title={spots.length ? 'Aucun restaurant ne correspond.' : 'Aucun restaurant pour l’instant.'} text={spots.length ? 'Essaie un autre mot ou retire un filtre.' : 'Les vendeurs s’inscrivent depuis l’application.'}>
          {!!spots.length && (
            <>
              <Button label="Effacer les filtres" icon="x" kind="primary" onPress={() => set({ ...EMPTY })} />
              <Button label="Voir tous les restaurants" icon="list" onPress={() => { set({ ...EMPTY }); router.setParams({ statut: undefined }); }} />
            </>
          )}
        </Empty>
      ) : (
        <>
          <Table
            columns={columns}
            rows={shown}
            loading={loading && !data}
            rowKey={(s) => s.id}
            rowLabel={(s) => s.name}
            onRowPress={(s) => router.push({ pathname: '/admin/restaurants/[id]', params: { id: s.id } })}
            selected={selected}
            onSelect={moderator ? (id, on) => setSelected((x) => { const n = new Set(x); if (on) n.add(id); else n.delete(id); return n; }) : undefined}
          />
          {data && <Pagination page={page} pages={pages} onPage={setPage} summary={`${(page - 1) * PER_PAGE + 1} à ${Math.min(page * PER_PAGE, rows.length)} sur ${rows.length} · tri : date d’inscription, du plus récent`} />}
        </>
      )}
      {selected.size > 0 && (
        <View style={st.bulkWrap} pointerEvents="box-none">
        <View style={st.bulk} accessibilityRole="toolbar">
          <Text style={st.bulkCount}>{plural(selected.size, 'sélectionné')}</Text>
          <Button label="Valider" icon="check" kind="primary" busy={busy} disabled={!picked.some((s) => s.status !== 'active')} onPress={validate} />
          <Button label="Suspendre" icon="ban" kind="danger" disabled={busy || !picked.some((s) => s.status !== 'suspended')} onPress={suspend} />
          <Button label="Exporter" icon="download" disabled={busy} onPress={() => exportCsv(picked)} />
          <Pressable accessibilityRole="button" accessibilityLabel="Annuler la sélection" onPress={() => setSelected(new Set())} style={st.bulkClose}>
            <Icon name="x" size={20} color={colors.creme} />
          </Pressable>
        </View>
        </View>
      )}
      <ReasonDialog request={reason} onClose={() => setReason(null)} />
      <SuccessToast notice={toast.notice} onClose={toast.hide} />
    </Page>
  );
}

const st = StyleSheet.create({
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  name: { flexDirection: 'row', alignItems: 'center', gap: 12, flexShrink: 1 },
  cell: { fontFamily: fonts.textSemi, fontSize: 15, color: colors.brun },
  // Fixée en bas de la fenêtre, à droite de la barre latérale.
  bulkWrap: { position: 'fixed' as 'absolute', left: 248, right: 0, bottom: 24, alignItems: 'center' },
  bulk: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.brun, borderRadius: 26, paddingVertical: 8, paddingLeft: 22, paddingRight: 8, boxShadow: '0px 16px 40px rgba(58,26,20,0.35)' },
  bulkCount: { fontFamily: fonts.display, fontSize: 15, color: colors.creme, marginRight: 4 },
  bulkClose: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
