import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { can, ROLE_NAMES } from '@/admin/api';
import { auth } from '@/auth';
import { lastSeen, plural, shortDate } from '@/admin/format';
import { useAdmin, useLoad } from '@/admin/session';
import { A, Bone, Button, Card, Crumbs, DeleteDialog, Empty, ErrorLine, Failed, Kpi, Page, Pill, ReasonDialog, ReasonRequest, styles as ui, SuccessToast, T, useNotice } from '@/admin/ui';
import { colors } from '@/ui/theme';

const WARNINGS = ['Merci de rester courtois dans tes avis.', 'Tes avis doivent parler d’une vraie visite.', 'Les informations de ta fiche semblent fausses : merci de les corriger.'];

/** 09 · Utilisateur · Fiche (17 : confirmation avant suppression) */
export default function Utilisateur() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { api, me, refresh } = useAdmin();
  const { data, error, loading, reload } = useLoad(() => api.user(id), `utilisateur-${id}`);
  const [reason, setReason] = useState<ReasonRequest | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [phone, setPhone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [recup, setRecup] = useState<{ code: string; expire: string } | null>(null);
  const [recupBusy, setRecupBusy] = useState(false);
  const toast = useNotice();
  const back = () => router.push('/admin/utilisateurs');
  const crumbs = <Crumbs items={[{ label: 'Utilisateurs', onPress: back }, { label: data?.name ?? '…' }]} />;

  if (error) return <Page title="Utilisateur" crumbs={crumbs}><Failed error={error} onRetry={reload} /></Page>;
  if (!data && !loading)
    return (
      <Page title="Utilisateur introuvable" crumbs={crumbs}>
        <Empty title="Ce compte n’existe plus." text="Il a peut-être été supprimé.">
          <Button label="Voir tous les utilisateurs" icon="list" kind="primary" onPress={back} />
        </Empty>
      </Page>
    );
  if (!data) return <Page title=" " crumbs={crumbs}><Bone w="100%" h={320} /></Page>;

  const u = data;
  const moderator = can(me?.role, 'moderator');
  const admin = can(me?.role, 'admin');
  const protectedAccount = !!u.team || u.id === me?.id;

  const warn = () =>
    setReason({
      title: `Avertir ${u.name} ?`, text: 'Le message s’affiche dans son application à sa prochaine ouverture.', label: 'Message', confirm: 'Envoyer', icon: 'bell', presets: WARNINGS,
      run: async (msg) => {
        await api.warn(u.id, msg);
        toast.show('Message envoyé', `${u.name} le verra à sa prochaine ouverture de l’application.`);
        reload();
      },
    });
  const suspend = () =>
    setReason({
      title: `Suspendre ${u.name} ?`, text: 'Le compte ne peut plus publier d’avis, de signalement, de fiche ni de vidéo. Ses contenus restent en ligne : masque-les si besoin.', label: 'Motif (gardé dans le journal)', confirm: 'Suspendre', tone: 'red', icon: 'ban',
      presets: ['Faux avis en série', 'Propos insultants', 'Spam', 'Usurpation'],
      run: async (why) => {
        await api.suspendUser(u.id, why);
        toast.show('Compte suspendu', `${u.name} ne peut plus rien publier.`);
        reload();
      },
    });
  const reactivate = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await api.unsuspendUser(u.id);
      toast.show('Compte réactivé', `${u.name} peut de nouveau publier.`);
      reload();
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const giveCode = async () => {
    setRecupBusy(true);
    setProblem(null);
    const r = await auth().codeRecuperation(u.id);
    setRecupBusy(false);
    if (r.ok) setRecup({ code: r.code, expire: r.expire });
    else setProblem(r.message);
  };
  const reveal = () =>
    setReason({
      title: 'Afficher le numéro en entier ?', text: 'La raison et la consultation sont inscrites dans le journal.', label: 'Raison de la consultation', confirm: 'Afficher', icon: 'eye', min: 5,
      presets: ['Vérifier un faux avis', 'Répondre à une demande de la personne'],
      run: async (why) => setPhone(await api.revealPhone(u.id, why)),
    });

  return (
    <Page
      crumbs={crumbs}
      title={u.name}
      subtitle={
        <View style={[ui.row10, { flexWrap: 'wrap', gap: 6 }]}>
          {u.suspended && <Pill label="Suspendu" tone="red" />}
          {u.team && <Pill label={ROLE_NAMES[u.team]} tone="dark" dot={false} />}
          <Text style={T.sub}>{phone ?? u.phone} · {u.commune || 'commune inconnue'} · inscrit le {shortDate(u.created_at)} · dernière connexion : {lastSeen(u.last_seen).toLowerCase()}</Text>
        </View>
      }
      actions={
        <>
          {moderator && <Button label="Avertir" icon="bell" onPress={warn} />}
          {admin && !protectedAccount && (u.suspended ? <Button label="Réactiver" icon="refresh" busy={busy} onPress={reactivate} /> : <Button label="Suspendre" icon="ban" kind="danger" onPress={suspend} />)}
          {admin && !protectedAccount && <Button label="Supprimer" icon="trash" kind="dangerFill" onPress={() => setDeleting(true)} />}
        </>
      }>
      <ErrorLine text={problem} />
      {u.suspended && (
        <View style={st.banner}>
          <Text style={T.body}>Compte suspendu. Motif : {u.suspension || 'non précisé'}</Text>
        </View>
      )}
      <View style={{ flexDirection: 'row', gap: 14 }}>
        <Kpi label="Avis publiés" value={String(u.reviews)} delta={u.reviews_new ? `+${u.reviews_new}` : null} source="30 jours" />
        <Kpi label="Favoris" value={String(u.favorites)} source="Restaurants enregistrés" />
        <Kpi label="Dernière connexion" value={lastSeen(u.last_seen)} source={`Inscrit le ${shortDate(u.created_at)}`} />
        <Kpi label="Signalements reçus" value={String(u.reports_received)} source="Depuis l’inscription" />
      </View>
      <View style={{ flexDirection: 'row', gap: 20, alignItems: 'flex-start' }}>
        <Card title="Historique" style={{ flex: 1 }}>
          {u.history.map((h, i) => (
            <View key={`${h.at}-${i}`} style={[st.line, i === u.history.length - 1 && { borderBottomWidth: 0 }]}>
              <Text style={[T.body, { flex: 1 }]}>{h.label}</Text>
              <Text style={T.body}>{lastSeen(h.at)}</Text>
            </View>
          ))}
        </Card>
        <View style={{ width: 340, gap: 20 }}>
          {u.spot && (
            <Card title="Restaurant">
              <Text style={[T.body, { marginBottom: 12 }]}>{u.spot.name}</Text>
              <Button label="Ouvrir la fiche" icon="home" onPress={() => router.push({ pathname: '/admin/restaurants/[id]', params: { id: u.spot?.id ?? '' } })} />
            </Card>
          )}
          <Card title="Connexion">
            {recup ? (
              <>
                <Text selectable style={st.code}>{recup.code.replace(/(\d{3})(\d{3})/, '$1 $2')}</Text>
                <Text style={[T.body, { lineHeight: 23 }]}>Code de récupération valable jusqu’au {shortDate(recup.expire)}. Envoie-le sur WhatsApp à son numéro, et à personne d’autre : il lui permet de reprendre son compte sur un nouveau téléphone, ou de choisir un nouveau code vendeur. Le numéro est aussi débloqué.</Text>
              </>
            ) : (
              <>
                <Text style={[T.body, { lineHeight: 23, marginBottom: 14 }]}>Nouveau téléphone, code vendeur oublié ou compte bloqué ? Vérifie d’abord que la demande vient bien de son WhatsApp.</Text>
                {moderator && <Button label="Donner un code de récupération" icon="lock" busy={recupBusy} onPress={() => void giveCode()} />}
              </>
            )}
          </Card>
          <Card title="Vie privée">
            <Text style={[T.body, { lineHeight: 23, marginBottom: 14 }]}>
              {phone ? `Numéro : ${phone}` : 'Le numéro est masqué. Pour le voir en entier, une raison est demandée et la consultation est journalisée.'}
            </Text>
            {moderator && !phone && <Button label="Afficher le numéro" icon="eye" onPress={reveal} />}
          </Card>
        </View>
      </View>
      <ReasonDialog request={reason} onClose={() => setReason(null)} />
      {deleting && (
        <DeleteDialog
          title={`Supprimer le compte de ${u.name} ?`}
          text={`${plural(u.reviews, 'avis', 'avis')} et ${plural(u.favorites, 'favori')} seront supprimés${u.spot ? `, ainsi que le restaurant ${u.spot.name} et ses vidéos` : ''}. Cette action est définitive.`}
          onClose={() => setDeleting(false)}
          run={async () => {
            await api.deleteUser(u.id);
            void refresh();
            router.replace('/admin/utilisateurs');
          }}
        />
      )}
      <SuccessToast notice={toast.notice} onClose={toast.hide} />
    </Page>
  );
}

const st = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, borderBottomWidth: 1, borderBottomColor: A.line },
  code: { fontFamily: 'monospace', fontSize: 34, letterSpacing: 4, color: colors.brun, marginBottom: 10 },
  banner: { backgroundColor: A.redBg, borderRadius: 16, padding: 16, borderLeftWidth: 4, borderLeftColor: colors.rouge },
});
