import { router, useLocalSearchParams } from 'expo-router';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { can, QueuedReview, QueuedVideo, Report } from '@/admin/api';
import { ago, plural, shortDate } from '@/admin/format';
import { useAdmin, useLoad } from '@/admin/session';
import { useSignedUrl } from '@/admin/VideoTile';
import { A, Avatar, Bone, Button, Card, Dialog, Empty, ErrorLine, Failed, Kbd, Page, Pill, ReasonDialog, ReasonRequest, Stars, styles as ui, SuccessToast, T, Tabs, useNotice } from '@/admin/ui';
import { colors, fonts } from '@/ui/theme';
import { VideoBox } from '@/video/VideoBox';

type Tab = 'videos' | 'avis' | 'signalements';
const TABS: Tab[] = ['videos', 'avis', 'signalements'];
const WARNINGS = ['Merci de rester courtois dans tes avis.', 'Ton avis ne respecte pas les règles de PorcHub : il a été retiré.', 'Les informations de ta fiche semblent fausses : merci de les corriger.'];

/** Raccourcis clavier, ignorés pendant la saisie ou quand une fenêtre est ouverte. */
function useKeys(handlers: Record<string, () => void>, enabled: boolean) {
  const ref = useRef(handlers);
  useEffect(() => {
    ref.current = handlers;
  });
  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return;
    const key = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName ?? '';
      if (['INPUT', 'TEXTAREA'].includes(tag) || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key === 'Delete' || e.key === 'Backspace' ? 'Suppr' : e.key.toUpperCase();
      const run = ref.current[k];
      if (run) {
        e.preventDefault();
        run();
      }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [enabled]);
}

/** 05 · 06 · 07 · Contenus (15 : rien à modérer) */
export default function Contenus() {
  const params = useLocalSearchParams<{ onglet?: string }>();
  const tab: Tab = TABS.includes(params.onglet as Tab) ? (params.onglet as Tab) : 'videos';
  const { me } = useAdmin();
  const todo = me?.todo;
  const counts = { videos: todo?.videos ?? 0, avis: todo?.reviews ?? 0, signalements: todo?.reports ?? 0 };
  const total = counts.videos + counts.avis + counts.signalements;
  const legend = (
    <View style={[ui.row10, { gap: 8 }]}>
      {[['A', 'approuver'], ['R', 'refuser'], ['Suppr', 'supprimer']].map(([k, l]) => (
        <View key={k} style={[ui.row10, { gap: 6 }]}>
          <Kbd label={k} />
          <Text style={T.small}>{l}</Text>
        </View>
      ))}
      {tab !== 'signalements' && (
        <View style={[ui.row10, { gap: 6 }]}>
          <Kbd label="J" />
          <Kbd label="K" />
          <Text style={T.small}>suivant</Text>
        </View>
      )}
    </View>
  );
  return (
    <Page title="Contenus" subtitle={`Modération · ${plural(total, 'élément')} à traiter`} actions={tab !== 'signalements' && total > 0 ? legend : undefined}>
      <Tabs
        value={tab}
        onChange={(onglet) => router.setParams({ onglet })}
        tabs={[
          { value: 'videos', label: 'Vidéos', count: counts.videos },
          { value: 'avis', label: 'Avis', count: counts.avis },
          { value: 'signalements', label: 'Signalements', count: counts.signalements },
        ]}
      />
      {tab === 'videos' && <Videos />}
      {tab === 'avis' && <Reviews />}
      {tab === 'signalements' && <Reports />}
    </Page>
  );
}

/** 15 · Rien à modérer. */
function AllClear({ what }: { what: string }) {
  const { me } = useAdmin();
  const t = me?.todo;
  const nothing = !t || t.videos + t.reviews + t.reports === 0;
  return nothing ? (
    <Empty mood="content" title="Tout est à jour." text="Aucune vidéo, aucun avis ni signalement en attente. L’onglet se met à jour chaque minute.">
      <Button label="Retour au tableau de bord" icon="grid" kind="primary" onPress={() => router.push('/admin')} />
    </Empty>
  ) : (
    <Empty mood="content" title={`Aucun ${what} en attente.`} text="Il reste des éléments dans les autres onglets." />
  );
}

/** Liste à gauche, détail à droite ; sélection qui avance seule après chaque décision. */
function useQueue<T extends { id: string | number }>(load: () => Promise<T[]>) {
  const { refresh } = useAdmin();
  const { data, error, loading, reload } = useLoad(load, 'file');
  // Les éléments traités disparaissent tout de suite, sans attendre la relecture.
  const [gone, setGone] = useState<(string | number)[]>([]);
  const [current, setCurrent] = useState<string | number | null>(null);
  const list = (data ?? []).filter((i) => !gone.includes(i.id));
  const index = Math.max(0, list.findIndex((i) => i.id === current));
  const selected = list[index];
  const move = (step: number) => list.length && setCurrent(list[(index + step + list.length) % list.length].id);
  /** Retire l'élément traité et passe au suivant. */
  const done = (id: string | number) => {
    const at = list.findIndex((i) => i.id === id);
    const rest = list.filter((i) => i.id !== id);
    setGone((g) => [...g, id]);
    setCurrent(rest[Math.min(at, rest.length - 1)]?.id ?? null);
    void refresh();
  };
  return { items: list, ready: !!data, error, loading, reload, selected, select: setCurrent, move, done };
}

function Split({ list, detail }: { list: ReactNode; detail: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', gap: 20, alignItems: 'flex-start' }}>
      <View style={[ui.card, { width: 340, padding: 8, gap: 4 }]}>{list}</View>
      <View style={{ flex: 1, minWidth: 0, gap: 16 }}>{detail}</View>
    </View>
  );
}

function QueueItem({ on, label, onPress, children }: { on: boolean; label: string; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={onPress} style={({ hovered }: { hovered?: boolean }) => [st.item, on ? st.itemOn : hovered && { backgroundColor: A.field }]}>
      {children}
    </Pressable>
  );
}

function ListSkeleton() {
  return (
    <Split
      list={[0, 1, 2, 3].map((i) => (
        <View key={i} style={[st.item, { gap: 12 }]}>
          <Bone w={76} h={52} />
          <View style={{ gap: 8, flex: 1 }}>
            <Bone w="80%" />
            <Bone w="50%" h={10} />
          </View>
        </View>
      ))}
      detail={<Bone w="100%" h={340} />}
    />
  );
}

const duration = (s: number) => `0:${String(s).padStart(2, '0')}`;

/* ---------- 05 · Vidéos ---------- */
function Videos() {
  const { api } = useAdmin();
  const q = useQueue(() => api.videos());
  const settings = useLoad(() => api.settings(), 'reglages');
  const toast = useNotice();
  const v = q.selected;

  if (q.error) return <Failed error={q.error} onRetry={q.reload} />;
  if (!q.ready) return <ListSkeleton />;
  if (!v) return <AllClear what="vidéo" />;

  return (
    <>
      <Split
        list={q.items.map((x) => (
          <QueueItem key={x.id} on={x.id === v.id} label={`${x.spot_name}, vidéo ${x.rank}`} onPress={() => q.select(x.id)}>
            <View style={st.thumb} />
            <View style={{ flex: 1 }}>
              <Text style={T.body} numberOfLines={1}>{x.spot_name}</Text>
              <Text style={[T.small, { fontSize: 14 }]}>Vidéo {x.rank} · {duration(x.duration)}</Text>
            </View>
            <Text style={[T.small, { fontSize: 12 }]}>{ago(x.created_at)}</Text>
          </QueueItem>
        ))}
        detail={
          <VideoReview
            key={v.id}
            v={v}
            reasons={settings.data?.settings.refusal_reasons ?? []}
            criteria={settings.data?.settings.video_criteria ?? []}
            move={q.move}
            done={(title, text) => {
              toast.show(title, text);
              q.done(v.id);
            }}
          />
        }
      />
      <SuccessToast notice={toast.notice} onClose={toast.hide} />
    </>
  );
}

/** Une vidéo à examiner : son état repart de zéro pour chaque vidéo. */
function VideoReview({ v, reasons, criteria, move, done }: { v: QueuedVideo; reasons: string[]; criteria: string[]; move: (step: number) => void; done: (title: string, text: string) => void }) {
  const { api, me } = useAdmin();
  const url = useSignedUrl(v.path);
  const [motif, setMotif] = useState<string | null>(null);
  const [checked, setChecked] = useState<string[]>([]);
  const [reason, setReason] = useState<ReasonRequest | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const moderator = can(me?.role, 'moderator');

  const run = async (work: () => Promise<void>, title: string, text: string) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await work();
      done(title, text);
    } catch (e) {
      setProblem((e as Error).message);
      setBusy(false);
    }
  };
  const approve = () => run(() => api.decideVideo(v.id, true), 'Vidéo approuvée', `Visible sur la fiche de ${v.spot_name}${v.spot_status === 'active' ? '' : ' dès sa validation'}.`);
  const refuse = () => {
    if (motif) return run(() => api.decideVideo(v.id, false, motif), 'Vidéo refusée', `Le vendeur voit le motif : ${motif}.`);
    setReason({
      title: 'Refuser cette vidéo ?', text: 'Le vendeur voit le motif et peut en envoyer une autre.', label: 'Motif de refus', confirm: 'Refuser', tone: 'red', icon: 'x', presets: reasons,
      run: async (why) => {
        await api.decideVideo(v.id, false, why);
        done('Vidéo refusée', `Le vendeur voit le motif : ${why}.`);
      },
    });
  };
  useKeys({ A: approve, R: refuse, Suppr: () => setConfirm(true), J: () => move(1), K: () => move(-1) }, moderator && !reason && !confirm);

  return (
    <>
      <View style={st.player}>
        {url ? <VideoBox key={url} uri={url} label={`Vidéo de ${v.spot_name}`} autoplay contain style={StyleSheet.absoluteFill} /> : <Text style={[T.small, { color: A.border }]}>{url === null ? 'Fichier vidéo introuvable.' : 'Chargement de la vidéo…'}</Text>}
      </View>
      <Card style={{ flexDirection: 'row', gap: 20 }}>
        <View style={{ flex: 1, gap: 8 }}>
          <Pressable accessibilityRole="link" onPress={() => router.push({ pathname: '/admin/restaurants/[id]', params: { id: v.spot_id } })}>
            <Text style={T.h2}>{v.spot_name}</Text>
          </Pressable>
          <Text style={[T.body, { fontSize: 14, color: colors.brunDoux }]}>
            {v.commune} · vidéo {v.rank} · {duration(v.duration)}{v.size ? ` · ${Math.max(1, Math.round(v.size / 1048576))} Mo` : ''} · envoyée {ago(v.created_at)}
          </Text>
          {!!v.caption && <Text style={[T.body, { fontStyle: 'italic' }]}>« {v.caption} »</Text>}
          {v.spot_status !== 'active' && <Text style={[T.small, { color: colors.orangeFonce }]}>Restaurant pas encore en ligne : la vidéo sera visible à sa validation.</Text>}
          <View style={[ui.row10, { flexWrap: 'wrap', gap: 8 }]}>
            <Pill label={v.duration <= 30 ? 'Durée ok' : 'Trop longue'} tone={v.duration <= 30 ? 'green' : 'red'} />
            {criteria.map((c) => {
              const on = checked.includes(c);
              return (
                <Pressable key={c} accessibilityRole="checkbox" accessibilityLabel={c} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => setChecked(on ? checked.filter((x) => x !== c) : [...checked, c])} style={st.criterion}>
                  <Pill label={c} tone={on ? 'green' : 'grey'} />
                </Pressable>
              );
            })}
          </View>
        </View>
        <View style={{ width: 300, gap: 8 }}>
          <Text style={T.label}>Motif de refus</Text>
          <View style={[ui.row10, { flexWrap: 'wrap', gap: 8 }]}>
            {reasons.map((r) => (
              <Pressable key={r} accessibilityRole="radio" accessibilityLabel={r} accessibilityState={{ checked: motif === r }} aria-checked={motif === r} onPress={() => setMotif(motif === r ? null : r)} style={[st.motif, motif === r && { backgroundColor: colors.brun, borderColor: colors.brun }]}>
                <Text style={{ fontFamily: fonts.textBold, fontSize: 14, color: motif === r ? colors.creme : colors.brun }}>{r}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </Card>
      <ErrorLine text={problem} />
      {moderator && (
        <View style={ui.row10}>
          <Button label="Approuver" icon="check" kind="success" kbd="A" busy={busy} onPress={approve} />
          <Button label="Refuser avec motif" icon="x" kind="danger" kbd="R" disabled={busy} onPress={refuse} />
          <Button label="Supprimer" icon="trash" kind="dangerFill" kbd="Suppr" disabled={busy} onPress={() => setConfirm(true)} />
        </View>
      )}
      <ReasonDialog request={reason} onClose={() => setReason(null)} />
      <Dialog
        visible={confirm}
        onClose={() => setConfirm(false)}
        icon="trash"
        title="Supprimer cette vidéo ?"
        text={`Le fichier est effacé et le vendeur de ${v.spot_name} ne la verra plus. Pour lui laisser une explication, refuse-la plutôt avec un motif.`}
        actions={
          <>
            <Button label="Annuler" onPress={() => setConfirm(false)} />
            <Button label="Supprimer" icon="trash" kind="dangerFill" busy={busy} onPress={() => { setConfirm(false); void run(() => api.deleteVideo(v.id), 'Vidéo supprimée', 'Le fichier a été effacé.'); }} />
          </>
        }
      />
    </>
  );
}

/* ---------- 06 · Avis ---------- */
function Reviews() {
  const { api, me } = useAdmin();
  const q = useQueue(() => api.reviews());
  const [reason, setReason] = useState<ReasonRequest | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const toast = useNotice();
  const r = q.selected;
  const moderator = can(me?.role, 'moderator');

  const run = async (work: (x: QueuedReview) => Promise<void>, done: [string, string]) => {
    if (!r || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await work(r);
      toast.show(...done);
      q.done(r.id);
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const keep = () => run((x) => api.decideReview(x.id, true), ['Avis gardé', 'Il reste en ligne ; les signalements sont classés.']);
  const hide = () =>
    r &&
    setReason({
      title: 'Masquer cet avis ?', text: 'Il disparaît de la fiche. Son auteur ne peut ni l’effacer ni le republier.', label: 'Motif (gardé dans le journal)', confirm: 'Masquer', tone: 'red', icon: 'x',
      presets: ['Propos insultants', 'Faux avis', 'Publicité ou spam', 'Hors sujet'],
      run: async (why) => {
        await api.decideReview(r.id, false, why);
        toast.show('Avis masqué', `Il n’apparaît plus sur ${r.spot_name}.`);
        q.done(r.id);
      },
    });
  useKeys({ A: keep, R: () => hide(), Suppr: () => setConfirm(true), J: () => q.move(1), K: () => q.move(-1) }, moderator && !!r && !reason && !confirm);

  if (q.error) return <Failed error={q.error} onRetry={q.reload} />;
  if (!q.ready) return <ListSkeleton />;
  if (!r) return <AllClear what="avis" />;

  return (
    <>
      <Split
        list={q.items.map((x) => (
          <QueueItem key={x.id} on={x.id === r.id} label={`Avis de ${x.author}`} onPress={() => q.select(x.id)}>
            <Avatar name={x.author} />
            <View style={{ flex: 1 }}>
              <Text style={T.body} numberOfLines={1}>{x.author}</Text>
              <Text style={[T.small, { fontSize: 14 }]} numberOfLines={1}>{x.spot_name} · {plural(x.stars, 'étoile')}</Text>
            </View>
          </QueueItem>
        ))}
        detail={
          <>
            <Card>
              <View style={[ui.rowBetween, { alignItems: 'flex-start' }]}>
                <View style={[ui.row10, { gap: 12 }]}>
                  <Avatar name={r.author} size={48} />
                  <View>
                    <Pressable accessibilityRole="link" onPress={() => router.push({ pathname: '/admin/utilisateurs/[id]', params: { id: r.author_id } })}>
                      <Text style={T.h2}>{r.author}</Text>
                    </Pressable>
                    <Text style={[T.small, { fontSize: 14 }]}>{r.commune || 'Commune inconnue'} · membre depuis {shortDate(r.author_since)} · {plural(r.author_reviews, 'avis', 'avis')}</Text>
                  </View>
                </View>
                <Stars value={r.stars} size={20} />
              </View>
              <Text style={[T.small, { fontSize: 14, marginTop: 18 }]}>Sur : {r.spot_name} · {ago(r.updated_at)}</Text>
              <Text style={[T.body, { fontSize: 17, lineHeight: 26, marginTop: 6 }]}>{r.body || '(avis sans texte)'}</Text>
              <View style={[ui.row10, { marginTop: 14 }]}>
                {r.reports > 0 && <Pill label={`Signalé ${r.reports} fois`} tone="red" />}
                {r.sensitive && <Pill label="Mot sensible détecté" tone="orange" />}
              </View>
            </Card>
            <ErrorLine text={problem} />
            {moderator && (
              <View style={ui.row10}>
                <Button label="Garder" icon="check" kind="success" kbd="A" busy={busy} onPress={keep} />
                <Button label="Masquer avec motif" icon="x" kind="danger" kbd="R" disabled={busy} onPress={hide} />
                <Button label="Supprimer" icon="trash" kind="dangerFill" kbd="Suppr" disabled={busy} onPress={() => setConfirm(true)} />
              </View>
            )}
          </>
        }
      />
      <ReasonDialog request={reason} onClose={() => setReason(null)} />
      <Dialog
        visible={confirm}
        onClose={() => setConfirm(false)}
        icon="trash"
        title="Supprimer cet avis ?"
        text="Il est effacé définitivement : son auteur pourra en écrire un nouveau. Pour l’empêcher de republier, masque-le plutôt."
        actions={
          <>
            <Button label="Annuler" onPress={() => setConfirm(false)} />
            <Button label="Supprimer" icon="trash" kind="dangerFill" busy={busy} onPress={() => { setConfirm(false); void run((x) => api.deleteReview(x.id), ['Avis supprimé', 'Il a été effacé.']); }} />
          </>
        }
      />
      <SuccessToast notice={toast.notice} onClose={toast.hide} />
    </>
  );
}

/* ---------- 07 · Signalements ---------- */
function Reports() {
  const { api, me } = useAdmin();
  const q = useQueue(() => api.reports());
  const [reason, setReason] = useState<ReasonRequest | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const toast = useNotice();
  const r = q.selected;
  const moderator = can(me?.role, 'moderator');

  const decide = async (x: Report, action: 'remove' | 'reject', done: [string, string]) => {
    setBusy(action);
    setProblem(null);
    try {
      await api.decideReport(x.id, action);
      toast.show(...done);
      q.done(x.id);
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const warn = (x: Report) =>
    setReason({
      title: x.review_id ? `Avertir ${x.review_author} ?` : `Avertir le vendeur de ${x.spot_name} ?`,
      text: 'Le message s’affiche dans son application à sa prochaine ouverture. Le contenu reste en ligne.',
      label: 'Message', confirm: 'Envoyer', icon: 'bell', presets: WARNINGS, min: 2,
      run: async (msg) => {
        await api.decideReport(x.id, 'warn', msg);
        toast.show('Message envoyé', 'Il sera affiché à la prochaine ouverture de l’application.');
        q.done(x.id);
      },
    });

  if (q.error) return <Failed error={q.error} onRetry={q.reload} />;
  if (!q.ready) return <ListSkeleton />;
  if (!r) return <AllClear what="signalement" />;

  const from = (x: Report) => (x.reporter ? `${x.reporter}${x.reporter_vendor ? ' (vendeur)' : ''}` : 'Visiteur sans compte');
  return (
    <>
      <View style={{ flexDirection: 'row', gap: 20, alignItems: 'flex-start' }}>
        <View style={[ui.card, { flex: 1, padding: 0, overflow: 'hidden' }]}>
          <View style={[st.tr, { backgroundColor: A.field }]}>
            {['Contenu', 'Motif', 'Signalé par', 'Date', 'Statut'].map((h, i) => (
              <Text key={h} style={[T.th, { flex: [1.6, 1.3, 1.3, 0.6, 0.9][i] }]}>{h}</Text>
            ))}
          </View>
          {q.items.map((x) => (
            <Pressable key={x.id} accessibilityRole="button" accessibilityLabel={`Signalement : ${x.reason}, ${x.spot_name}`} accessibilityState={{ selected: x.id === r.id }} onPress={() => q.select(x.id)} style={[st.tr, x.id === r.id && { backgroundColor: '#FFF1E8' }]}>
              <View style={{ flex: 1.6 }}>
                <Text style={[T.body, { fontFamily: fonts.textBold }]} numberOfLines={1}>{x.review_id ? `Avis de ${x.review_author || 'compte supprimé'}` : `Fiche ${x.spot_name}`}</Text>
                {x.review_id && <Text style={T.small} numberOfLines={1}>sur {x.spot_name}</Text>}
              </View>
              <Text style={[T.body, { flex: 1.3 }]}>{x.reason}</Text>
              <Text style={[T.body, { flex: 1.3 }]} numberOfLines={1}>{from(x)}</Text>
              <Text style={[T.body, { flex: 0.6 }]}>{shortDate(x.created_at)}</Text>
              <View style={{ flex: 0.9 }}>
                <Pill label="À traiter" tone="orange" />
              </View>
            </Pressable>
          ))}
        </View>
        <Card style={{ width: 400 }} title={`Signalement du ${shortDate(r.created_at)}`}>
          <Text style={[T.body, { fontSize: 14, color: colors.brunDoux, marginTop: -6 }]}>
            Motif : {r.reason.toLowerCase()} · signalé par {from(r)}
          </Text>
          {r.review_id ? (
            <View style={st.quote}>
              <Text style={[T.body, { lineHeight: 23 }]}>« {r.review_text || '(avis sans texte)'} »</Text>
              <Text style={T.small}>
                {r.review_author || 'Compte supprimé'}{r.review_stars ? ` · ${plural(r.review_stars, 'étoile')}` : ''}{r.review_status === 'hidden' ? ' · déjà masqué' : ''}
              </Text>
            </View>
          ) : (
            <Pressable accessibilityRole="link" onPress={() => router.push({ pathname: '/admin/restaurants/[id]', params: { id: r.spot_id } })} style={st.quote}>
              <Text style={T.body}>Fiche du restaurant {r.spot_name}</Text>
              <Text style={[T.small, { color: colors.orangeFonce }]}>Ouvrir la fiche</Text>
            </Pressable>
          )}
          <Text style={[T.body, { fontSize: 14, lineHeight: 21, marginVertical: 12 }]}>
            {r.review_id ? '« Retirer » masque l’avis : son auteur ne peut ni l’effacer ni le republier.' : '« Retirer » suspend le restaurant : il quitte la carte et le vendeur voit le motif.'}
          </Text>
          <ErrorLine text={problem} />
          {moderator && (
            <View style={{ gap: 10 }}>
              <Button block label="Retirer le contenu" icon="trash" kind="dangerFill" busy={busy === 'remove'} disabled={!!busy} onPress={() => decide(r, 'remove', ['Contenu retiré', r.review_id ? 'L’avis n’est plus visible.' : `${r.spot_name} est suspendu.`])} />
              <Button block label="Avertir l’auteur" icon="bell" disabled={!!busy || (!!r.review_id && !r.review_author)} onPress={() => warn(r)} />
              <Button block label="Rejeter le signalement" icon="x" busy={busy === 'reject'} disabled={!!busy} onPress={() => decide(r, 'reject', ['Signalement rejeté', 'Le contenu reste en ligne.'])} />
            </View>
          )}
        </Card>
      </View>
      <ReasonDialog request={reason} onClose={() => setReason(null)} />
      <SuccessToast notice={toast.notice} onClose={toast.hide} />
    </>
  );
}

const st = StyleSheet.create({
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, padding: 10, borderRadius: 16, borderWidth: 2, borderColor: 'transparent' },
  itemOn: { backgroundColor: A.orangeBg, borderColor: colors.orange },
  thumb: { width: 76, height: 52, borderRadius: 10, backgroundColor: A.soft },
  player: { height: 340, borderRadius: 22, backgroundColor: '#2A120D', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  criterion: { minHeight: 44, justifyContent: 'center' },
  motif: { minHeight: 44, paddingHorizontal: 16, borderRadius: 99, borderWidth: 2, borderColor: A.border, alignItems: 'center', justifyContent: 'center' },
  tr: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 68, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: A.line },
  quote: { backgroundColor: A.field, borderRadius: 16, padding: 14, gap: 6, marginTop: 14 },
});
