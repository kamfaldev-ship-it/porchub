import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { can, Identity, SpotDetail, Stat } from '@/admin/api';
import { ago, hoursRows, num, percent, shortDate, SPOT_TYPES, whatsapp } from '@/admin/format';
import { useAdmin, useLoad } from '@/admin/session';
import { A, Bone, Button, Card, Crumbs, Empty, ErrorLine, Failed, Field, Kpi, Page, Pill, ReasonDialog, ReasonRequest, SPOT_STATUS, Stars, styles as ui, SuccessToast, T, useNotice } from '@/admin/ui';
import { VideoTile } from '@/admin/VideoTile';
import { Icon } from '@/ui/Icon';
import { Mascot } from '@/ui/Mascot';
import { colors } from '@/ui/theme';

const VIDEO_STATUS = { approved: { label: 'Publiée', tone: 'green' }, pending: { label: 'En attente', tone: 'orange' }, refused: { label: 'Refusée', tone: 'red' } } as const;

/** 04 · Restaurant · Détail (19 : notification de succès) */
export default function Restaurant() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { api, me, refresh } = useAdmin();
  const { data, error, loading, reload } = useLoad(() => api.spot(id), `restaurant-${id}`);
  const [reason, setReason] = useState<ReasonRequest | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const toast = useNotice();
  const moderator = can(me?.role, 'moderator');
  const back = () => router.push('/admin/restaurants');

  const act = async (key: string, work: () => Promise<void>, done?: [string, string]) => {
    setBusy(key);
    setProblem(null);
    try {
      await work();
      if (done) toast.show(...done);
      reload();
      void refresh();
    } catch (e) {
      setProblem((e as Error).message);
      // Une fiche modifiée entre-temps : on relit pour montrer la nouvelle version.
      reload();
    } finally {
      setBusy(null);
    }
  };

  const crumbs = <Crumbs items={[{ label: 'Restaurants', onPress: back }, { label: data?.name ?? '…' }]} />;
  if (error) return <Page title="Restaurant" crumbs={crumbs}><Failed error={error} onRetry={reload} /></Page>;
  if (!data && !loading)
    return (
      <Page title="Restaurant introuvable" crumbs={crumbs}>
        <Empty title="Ce restaurant n’existe plus." text="Il a peut-être été supprimé avec le compte de son vendeur.">
          <Button label="Voir tous les restaurants" icon="list" kind="primary" onPress={back} />
        </Empty>
      </Page>
    );
  if (!data) return <Page title=" " crumbs={crumbs}><Bone w="100%" h={420} /></Page>;

  const s = data;
  const status = SPOT_STATUS[s.status];
  const waitingVideos = s.videos.filter((v) => v.status === 'pending').length;
  const approved = s.videos.filter((v) => v.status === 'approved').length;
  const cover = s.videos.find((v) => v.status === 'approved');
  const identity = s.pending_identity;

  const suspend = () =>
    setReason({
      title: `Suspendre ${s.name} ?`,
      text: 'Le restaurant disparaît de la carte. Le vendeur voit le motif dans son application et peut corriger sa fiche ; il faudra la revalider.',
      label: 'Motif, visible par le vendeur',
      confirm: 'Suspendre',
      tone: 'red',
      icon: 'ban',
      presets: ['Adresse fausse', 'Restaurant fermé', 'Informations trompeuses', 'Doublon'],
      run: async (why) => {
        await api.suspendSpot(s.id, why);
        toast.show('Restaurant suspendu', `${s.name} n’est plus visible sur la carte.`);
        reload();
        void refresh();
      },
    });
  const refuse = () =>
    setReason({
      title: `Demander une correction à ${s.name} ?`,
      text: 'La fiche reste hors de la carte. Le vendeur voit ce message, corrige et renvoie sa fiche.',
      label: 'Ce qu’il faut corriger',
      confirm: 'Envoyer',
      presets: ['Adresse incomplète', 'Position sur la carte fausse', 'Nom du restaurant à préciser', 'Prix incohérents'],
      run: async (why) => {
        await api.refuseSpot(s.id, why);
        toast.show('Correction demandée', `Le vendeur de ${s.name} voit ton message dans son application.`);
        reload();
        void refresh();
      },
    });
  const refuseVideo = (videoId: string) =>
    setReason({
      title: 'Refuser cette vidéo ?',
      text: 'Le vendeur voit le motif et peut en envoyer une autre.',
      label: 'Motif de refus',
      confirm: 'Refuser',
      tone: 'red',
      icon: 'x',
      presets: ['Vidéo trop sombre', 'Prix non visibles', 'Hors sujet', 'Contenu inapproprié', 'Doublon'],
      run: async (why) => {
        await api.decideVideo(videoId, false, why);
        reload();
        void refresh();
      },
    });
  const contact = () =>
    act('wa', async () => {
      const phone = await api.spotPhone(s.id);
      await Linking.openURL(whatsapp(phone));
    });

  return (
    <Page
      crumbs={crumbs}
      title={s.name}
      subtitle={
        <View style={[ui.row10, { flexWrap: 'wrap', gap: 6 }]}>
          <Pill {...status} />
          <Pill label={SPOT_TYPES[s.type] ?? s.type} dot={false} />
          {s.is_test && <Pill label="Spot d’essai" tone="amber" dot={false} />}
          <Text style={T.sub}>
            · {s.commune} · {s.submitted_at ? `inscrit le ${shortDate(s.submitted_at)}` : 'ajouté par PorcHub'}
            {s.owner_id ? ` · vendeur : ${s.owner_name}` : ''}
          </Text>
        </View>
      }
      actions={
        moderator && (
          <>
            {s.owner_id && <Button label="WhatsApp" icon="msg" busy={busy === 'wa'} onPress={contact} />}
            {s.status !== 'suspended' && <Button label="Suspendre" icon="ban" kind="danger" onPress={suspend} />}
            {s.status === 'pending' && <Button label="Demander une correction" icon="pencil" onPress={refuse} />}
            {s.status !== 'active' && (
              <Button
                label="Valider"
                icon="check"
                kind="primary"
                busy={busy === 'validate'}
                onPress={() => act('validate', () => api.validateSpot(s.id, s.submitted_at), ['Restaurant validé', `${s.name} est visible sur la carte. Le vendeur le voit dans son application.`])}
              />
            )}
          </>
        )
      }>
      <ErrorLine text={problem} />
      {s.refusal !== '' && s.status !== 'active' && (
        <View style={[st.banner, s.status === 'suspended' && { backgroundColor: A.redBg }]}>
          <Icon name="info" size={20} color={s.status === 'suspended' ? colors.rougeFonce : A.amberFg} />
          <Text style={[T.body, { flex: 1 }]}>
            {s.status === 'suspended' ? `Suspendu ${ago(s.suspended_at)}. ` : 'Correction demandée. '}Message vu par le vendeur : « {s.refusal} »
          </Text>
        </View>
      )}
      <View style={{ flexDirection: 'row', gap: 20, alignItems: 'flex-start' }}>
        <View style={{ width: 340, gap: 20 }}>
          <Card>
            <Text style={[T.label, { color: colors.brunDoux, marginBottom: 10 }]}>Aperçu client</Text>
            <View style={st.preview}>
              {cover ? (
                <VideoTile path={cover.path} label={`la vidéo principale de ${s.name}`} width={308} height={150} />
              ) : (
                <View style={st.noVideo}>
                  <Text style={T.small}>Pas encore de vidéo publiée</Text>
                </View>
              )}
              <View style={{ padding: 14, gap: 6 }}>
                <Text style={T.h2}>{s.name}</Text>
                <View style={ui.row10}>
                  <Stars value={Math.round(s.rating)} />
                  <Text style={[T.body, { fontSize: 14 }]}>{s.reviews ? `${String(s.rating).replace('.', ',')} (${s.reviews} avis)` : 'Pas encore d’avis'}</Text>
                </View>
                <Text style={[T.body, { fontSize: 14 }]}>
                  {num(s.price_min)} – {num(s.price_max)} F
                </Text>
                <Text style={[T.body, { fontSize: 14 }]}>
                  {s.address}
                  {s.landmark ? ` · ${s.landmark}` : ''}, {s.commune}
                </Text>
                {s.closed_until && <Pill label={`Fermé jusqu’au ${shortDate(s.closed_until)}`} tone="red" />}
              </View>
            </View>
          </Card>
          {s.dishes.length > 0 && (
            <Card title="Plats en avant">
              {s.dishes.map((d) => (
                <View key={d.name} style={st.line}>
                  <Text style={[T.body, { flex: 1 }]}>{d.name}</Text>
                  <Text style={T.body}>{num(d.price)} F</Text>
                </View>
              ))}
            </Card>
          )}
        </View>

        <View style={{ flex: 1, minWidth: 0, gap: 20 }}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <StatCard label="Vues" stat={s.stats.view} />
            <StatCard label="Appels" stat={s.stats.call} />
            <StatCard label="Itinéraires" stat={s.stats.route} />
            <StatCard label="Favoris" stat={s.stats.favorite} />
          </View>
          <Card title="Vidéos" right={<Text style={T.sub}>{approved} publiée{approved > 1 ? 's' : ''} · {waitingVideos} en attente</Text>}>
            {s.videos.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                {s.videos.map((v, i) => (
                  <View key={v.id} style={{ width: 96, gap: 8 }}>
                    <VideoTile path={v.path} label={`la vidéo ${i + 1}`} width={96} height={120} />
                    <Pill {...VIDEO_STATUS[v.status]} />
                    {moderator && v.status === 'pending' && (
                      <View style={{ gap: 6 }}>
                        <Button label="Valider" kind="success" busy={busy === v.id} onPress={() => act(v.id, () => api.decideVideo(v.id, true), ['Vidéo publiée', `Les clients la voient sur la fiche de ${s.name}.`])} />
                        <Button label="Refuser" kind="danger" onPress={() => refuseVideo(v.id)} />
                      </View>
                    )}
                    {v.status === 'refused' && v.refusal !== '' && <Text style={T.small}>{v.refusal}</Text>}
                  </View>
                ))}
              </View>
            ) : (
              <Text style={T.sub}>Aucune vidéo envoyée.</Text>
            )}
          </Card>
          <View style={{ flexDirection: 'row', gap: 20 }}>
            <Card title="Horaires" style={{ flex: 1 }}>
              {hoursRows(s.hours).map((h) => (
                <View key={h.days} style={st.line}>
                  <Text style={[T.body, { flex: 1 }]}>{h.days}</Text>
                  <Text style={T.body}>{h.text}</Text>
                </View>
              ))}
            </Card>
            <Card title="Localisation" style={{ flex: 1 }}>
              <View style={st.map}>
                <Mascot mood="content" size={70} />
              </View>
              <Text style={[T.body, { fontSize: 14, marginTop: 10 }]}>
                {s.address}
                {s.landmark ? ` · repère : ${s.landmark}` : ''}
              </Text>
              <Button label="Voir sur Google Maps" icon="map" onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${s.latitude},${s.longitude}`)} />
            </Card>
          </View>
        </View>

        <View style={{ width: 300, gap: 20 }}>
          {identity && <IdentityCard spot={s} next={identity} moderator={moderator} busy={busy === 'identity'} decide={(accept) => act('identity', () => api.decideIdentity(s.id, identity, accept), accept ? ['Changement accepté', 'Le nouveau nom et la nouvelle adresse sont en ligne.'] : ['Changement refusé', 'L’ancienne version reste affichée.'])} />}
          <Note key={s.admin_note} spot={s} editable={moderator} save={(text) => act('note', () => api.saveNote(s.id, text), ['Note enregistrée', 'Visible seulement par l’équipe.'])} busy={busy === 'note'} />
          <Card title="Journal d’activité">
            {s.log.length ? (
              s.log.map((l, i) => (
                <View key={`${l.at}-${i}`} style={st.line}>
                  <View style={{ flex: 1 }}>
                    <Text style={[T.body, { fontSize: 14 }]}>{l.label}</Text>
                    {!!l.detail && <Text style={T.small} numberOfLines={2}>{l.detail}</Text>}
                  </View>
                  <Text style={T.small}>{ago(l.at)}</Text>
                </View>
              ))
            ) : (
              <Text style={T.sub}>Rien pour l’instant.</Text>
            )}
          </Card>
        </View>
      </View>
      <ReasonDialog request={reason} onClose={() => setReason(null)} />
      <SuccessToast notice={toast.notice} onClose={toast.hide} />
    </Page>
  );
}

function StatCard({ label, stat }: { label: string; stat: Stat }) {
  return <Kpi label={label} value={num(stat.now)} delta={percent(stat.now, stat.before)} source="7 jours" />;
}

function IdentityCard({ spot, next, moderator, busy, decide }: { spot: SpotDetail; next: Identity; moderator: boolean; busy: boolean; decide: (accept: boolean) => void }) {
  const rows: [string, string, string][] = [
    ['Nom', spot.name, next.name],
    ['Commune', spot.commune, next.commune],
    ['Adresse', spot.address, next.address],
    ['Repère', spot.landmark, next.landmark],
  ];
  return (
    <Card title="Changement demandé" style={{ borderColor: colors.orange, borderWidth: 2 }}>
      <Text style={[T.small, { marginTop: -8, marginBottom: 8 }]}>L’ancienne version reste affichée tant que tu n’as pas accepté.</Text>
      {rows.filter(([, a, b]) => a !== b).map(([k, a, b]) => (
        <View key={k} style={{ paddingVertical: 6, gap: 2 }}>
          <Text style={T.label}>{k}</Text>
          <Text style={[T.body, { fontSize: 14, textDecorationLine: 'line-through', color: colors.taupe }]}>{a || '—'}</Text>
          <Text style={[T.body, { fontSize: 14 }]}>{b || '—'}</Text>
        </View>
      ))}
      {moderator && (
        <View style={[ui.row10, { marginTop: 10 }]}>
          <Button label="Accepter" icon="check" kind="success" busy={busy} onPress={() => decide(true)} />
          <Button label="Refuser" kind="danger" disabled={busy} onPress={() => decide(false)} />
        </View>
      )}
    </Card>
  );
}

function Note({ spot, editable, save, busy }: { spot: SpotDetail; editable: boolean; save: (text: string) => void; busy: boolean }) {
  const [text, setText] = useState(spot.admin_note);
  return (
    <Card title="Notes internes">
      {editable ? (
        <View style={{ gap: 10 }}>
          <Field label="Visible seulement par l’équipe" value={text} onChange={setText} multiline max={1000} placeholder="Ex. : rencontrée au marché, rappeler pour la 2e vidéo." />
          {text !== spot.admin_note && <Button label="Enregistrer la note" kind="dark" busy={busy} onPress={() => save(text)} />}
        </View>
      ) : (
        <Text style={T.body}>{spot.admin_note || 'Aucune note.'}</Text>
      )}
    </Card>
  );
}

const st = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: A.amberBg, borderRadius: 16, padding: 16 },
  preview: { borderWidth: 1, borderColor: A.line, borderRadius: 18, overflow: 'hidden' },
  noVideo: { height: 150, backgroundColor: A.soft, alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40, borderBottomWidth: 1, borderBottomColor: A.line, paddingVertical: 4 },
  map: { height: 130, borderRadius: 14, backgroundColor: A.soft, alignItems: 'center', justifyContent: 'center' },
});
