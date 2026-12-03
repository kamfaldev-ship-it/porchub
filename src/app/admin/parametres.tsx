import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Alerts, can, Member, Role, ROLE_NAMES, Settings } from '@/admin/api';
import { lastSeen } from '@/admin/format';
import { useAdmin, useLoad } from '@/admin/session';
import { A, Bone, Button, Card, Dialog, ErrorLine, Failed, Field, IconButton, Page, Pill, Select, styles as ui, SuccessToast, T, useNotice } from '@/admin/ui';
import { askAlerts } from '@/lib/alerts';
import { Icon } from '@/ui/Icon';
import { colors, fonts } from '@/ui/theme';
import { Toggle } from '@/ui/Toggle';

type Section = 'equipe' | 'notifications' | 'criteres' | 'motifs' | 'conditions';
const SECTIONS: { value: Section; label: string }[] = [
  { value: 'equipe', label: 'Équipe et rôles' },
  { value: 'notifications', label: 'Notifications' },
  { value: 'criteres', label: 'Critères de validation' },
  { value: 'motifs', label: 'Motifs de refus' },
  { value: 'conditions', label: 'Conditions et confidentialité' },
];
const ROLES: Role[] = ['admin', 'moderator', 'reader'];
const COLS = [1.5, 1.5, 1.3, 1.5, 0.4];
/** +2250700000090 → +225 07 00 00 00 90 */
const spaced = (phone: string) => phone.replace(/^\+225(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/, '+225 $1 $2 $3 $4 $5');

/** 12 · Paramètres */
export default function Parametres() {
  const params = useLocalSearchParams<{ section?: string }>();
  const section: Section = SECTIONS.some((s) => s.value === params.section) ? (params.section as Section) : 'equipe';
  const { api, me } = useAdmin();
  const { data, error, reload } = useLoad(() => api.settings(), 'reglages');
  const toast = useNotice();
  const admin = can(me?.role, 'admin');

  if (error) return <Page title="Paramètres"><Failed error={error} onRetry={reload} /></Page>;

  const save = async <K extends keyof Settings>(key: K, value: Settings[K], done: string) => {
    await api.saveSetting(key, value);
    toast.show('Réglage enregistré', done);
    reload();
  };
  const s = data?.settings;

  return (
    <Page title="Paramètres" subtitle="Équipe, notifications et règles de modération">
      <View style={{ flexDirection: 'row', gap: 20, alignItems: 'flex-start' }}>
        <View style={[ui.card, { width: 240, padding: 8, gap: 2 }]} accessibilityRole="tablist">
          {SECTIONS.map((x) => {
            const on = x.value === section;
            return (
              <Pressable key={x.value} accessibilityRole="tab" accessibilityLabel={x.label} accessibilityState={{ selected: on }} aria-selected={on} onPress={() => router.setParams({ section: x.value })} style={[st.navItem, on && { backgroundColor: A.orangeBg }]}>
                <Text style={[T.body, { color: on ? colors.brun : colors.brunDoux }]}>{x.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 20 }}>
          {!data || !s ? (
            <Bone w="100%" h={300} />
          ) : (
            <>
              {section === 'equipe' && (
                <>
                  <Team team={data.team} admin={admin} reload={reload} notify={toast.show} />
                  <View style={{ flexDirection: 'row', gap: 20, alignItems: 'flex-start' }}>
                    <Notifications />
                    <ListEditor title="Motifs de refus prédéfinis" add="Ajouter un motif" items={s.refusal_reasons} editable={admin} onSave={(v) => save('refusal_reasons', v, 'Motifs de refus mis à jour.')} />
                  </View>
                </>
              )}
              {section === 'notifications' && <Notifications />}
              {section === 'motifs' && <ListEditor title="Motifs de refus prédéfinis" add="Ajouter un motif" items={s.refusal_reasons} editable={admin} onSave={(v) => save('refusal_reasons', v, 'Motifs de refus mis à jour.')} />}
              {section === 'criteres' && (
                <>
                  <View style={{ flexDirection: 'row', gap: 20, alignItems: 'flex-start' }}>
                    <ListEditor title="Points à vérifier sur une vidéo" add="Ajouter un point" hint="Cochés par le modérateur ; la durée (30 s au plus) est vérifiée seule." items={s.video_criteria} editable={admin} onSave={(v) => save('video_criteria', v, 'Critères mis à jour.')} />
                    <ListEditor title="Mots sensibles" add="Ajouter un mot" hint="Un avis qui en contient un passe dans l’onglet Avis, même sans signalement." items={s.sensitive_words} editable={admin} onSave={(v) => save('sensitive_words', v, 'Mots sensibles mis à jour.')} />
                  </View>
                  <Density value={s.density_min} editable={admin} onSave={(v) => save('density_min', v, `Seuil : ${v} restaurants par commune.`)} />
                </>
              )}
              {section === 'conditions' && (
                <Card title="Conditions et confidentialité">
                  <Text style={[T.body, { lineHeight: 24, marginBottom: 16 }]}>
                    Les textes affichés dans l’application. Ce qu’ils promettent côté équipe : numéros masqués par défaut, consultation d’un numéro seulement avec une raison écrite et journalisée, suppression d’un compte avec ses avis, favoris, restaurant et vidéos.
                  </Text>
                  <View style={ui.row10}>
                    <Button label="Conditions côté clients" icon="file" onPress={() => router.push('/conditions')} />
                    <Button label="Conditions côté vendeurs" icon="file" onPress={() => router.push('/vendeur/gestion/conditions')} />
                  </View>
                </Card>
              )}
            </>
          )}
        </View>
      </View>
      <SuccessToast notice={toast.notice} onClose={toast.hide} />
    </Page>
  );
}

function Team({ team, admin, reload, notify }: { team: Member[]; admin: boolean; reload: () => void; notify: (t: string, x: string) => void }) {
  const { api, me } = useAdmin();
  const [inviting, setInviting] = useState(false);
  const [removing, setRemoving] = useState<Member | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const change = async (m: Member, role: Role | null) => {
    setProblem(null);
    try {
      await api.setRole(m.id, role);
      notify(role ? 'Rôle modifié' : 'Membre retiré', role ? `${m.name} : ${ROLE_NAMES[role]}.` : `${m.name} n’a plus accès à l’administration.`);
      reload();
    } catch (e) {
      setProblem((e as Error).message);
    }
  };
  return (
    <View style={{ gap: 12 }}>
      <View style={ui.rowBetween}>
        <Text accessibilityRole="header" style={[T.h2, { fontSize: 24 }]}>Équipe et rôles</Text>
        {admin && <Button label="Inviter un membre" icon="plus" kind="primary" onPress={() => setInviting(true)} />}
      </View>
      <ErrorLine text={problem} />
      <View style={st.table}>
        <View style={[st.tr, { backgroundColor: A.field }]}>
          {['Membre', 'Téléphone', 'Rôle', 'Dernière connexion', ''].map((h, i) => (
            <Text key={h || i} style={[T.th, { flex: COLS[i] }]} numberOfLines={1}>{h}</Text>
          ))}
        </View>
        {team.map((m) => {
          const self = m.id === me?.id;
          return (
            <View key={m.id} style={st.tr}>
              <Text style={[T.body, { flex: COLS[0], fontFamily: fonts.textBold }]}>{m.name}{self ? ' (toi)' : ''}</Text>
              <Text style={[T.body, { flex: COLS[1] }]}>{spaced(m.phone)}</Text>
              <View style={{ flex: COLS[2], alignItems: 'flex-start' }}>
                {admin && !self ? (
                  <Select label="Rôle" value={m.role} onChange={(r) => change(m, r)} options={ROLES.map((r) => ({ value: r, label: ROLE_NAMES[r] }))} />
                ) : (
                  <Pill label={ROLE_NAMES[m.role]} tone={m.role === 'admin' ? 'dark' : 'grey'} />
                )}
              </View>
              <Text style={[T.body, { flex: COLS[3] }]}>{lastSeen(m.last_seen)}</Text>
              <View style={{ flex: COLS[4], alignItems: 'flex-end' }}>
                {admin && !self && <IconButton icon="trash" label={`Retirer ${m.name} de l’équipe`} onPress={() => setRemoving(m)} />}
              </View>
            </View>
          );
        })}
      </View>
      {inviting && <InviteDialog onClose={() => setInviting(false)} onDone={(text) => { notify('Membre ajouté', text); reload(); }} />}
      <Dialog
        visible={!!removing}
        onClose={() => setRemoving(null)}
        icon="ban"
        title={`Retirer ${removing?.name ?? ''} de l’équipe ?`}
        text="Son compte PorcHub reste actif ; seul l’accès à l’administration est retiré."
        actions={
          <>
            <Button label="Annuler" onPress={() => setRemoving(null)} />
            <Button label="Retirer" kind="dangerFill" onPress={() => { const m = removing; setRemoving(null); if (m) void change(m, null); }} />
          </>
        }
      />
    </View>
  );
}

function InviteDialog({ onClose, onDone }: { onClose: () => void; onDone: (text: string) => void }) {
  const { api } = useAdmin();
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<Role>('moderator');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await api.invite(phone, role);
      onDone(`Le compte ${phone} est ${ROLE_NAMES[role].toLowerCase()}. Il se connecte sur cette page avec son mot de passe habituel.`);
      onClose();
    } catch (e) {
      setProblem((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <Dialog
      visible
      onClose={onClose}
      icon="users"
      tone="orange"
      title="Inviter un membre"
      text="La personne doit déjà avoir un compte PorcHub (créé dans l’application)."
      actions={
        <>
          <Button label="Annuler" onPress={onClose} />
          <Button label="Ajouter à l’équipe" kind="primary" busy={busy} disabled={phone.replace(/\D/g, '').length < 10} onPress={submit} />
        </>
      }>
      <Field label="Numéro de téléphone" value={phone} onChange={setPhone} placeholder="07 00 00 00 00" keyboard="phone-pad" max={20} autoFocus />
      <View style={{ gap: 6 }}>
        <Text style={[T.label, { color: colors.brun }]}>Rôle</Text>
        <Select label="Rôle" value={role} onChange={setRole} options={ROLES.map((r) => ({ value: r, label: ROLE_NAMES[r] }))} />
        <Text style={T.small}>
          {role === 'admin' ? 'Tout, y compris l’équipe, les réglages, la suspension et la suppression des comptes.' : role === 'moderator' ? 'Restaurants, vidéos, avis, signalements et messages « Avertir ».' : 'Consultation seulement, sans numéro de téléphone.'}
        </Text>
      </View>
      <ErrorLine text={problem} />
    </Dialog>
  );
}

function Notifications() {
  const { api, me, setAlerts } = useAdmin();
  const [problem, setProblem] = useState<string | null>(null);
  const alerts = me?.alerts ?? { spots: true, videos: true, reports: true };
  const rows: { key: keyof Alerts; label: string }[] = [
    { key: 'spots', label: 'Nouveau restaurant à valider' },
    { key: 'videos', label: 'Vidéo à modérer' },
    { key: 'reports', label: 'Signalement reçu' },
  ];
  const toggle = async (key: keyof Alerts, on: boolean) => {
    setProblem(null);
    if (on && !(await askAlerts())) setProblem('Le navigateur bloque les notifications : autorise-les dans les réglages du site.');
    const next = { ...alerts, [key]: on };
    setAlerts(next);
    try {
      await api.saveAlerts(next);
    } catch (e) {
      setAlerts(alerts);
      setProblem((e as Error).message);
    }
  };
  return (
    <Card title="Notifications" style={{ flex: 1 }}>
      {rows.map((r, i) => (
        <View key={r.key} style={[st.toggleRow, i === rows.length - 1 && { borderBottomWidth: 0 }]}>
          <Text style={[T.body, { flex: 1 }]}>{r.label}</Text>
          <Toggle label={r.label} value={alerts[r.key]} onChange={(v) => void toggle(r.key, v)} />
        </View>
      ))}
      <Text style={[T.small, { marginTop: 8, lineHeight: 19 }]}>Alertes du navigateur, tant qu’une page d’administration est ouverte (vérification chaque minute).</Text>
      <ErrorLine text={problem} />
    </Card>
  );
}

/** Liste modifiable : chaque changement est enregistré tout de suite. */
function ListEditor({ title, items, onSave, editable, add, hint }: { title: string; items: string[]; onSave: (v: string[]) => Promise<void>; editable: boolean; add: string; hint?: string }) {
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const commit = async (next: string[]) => {
    setProblem(null);
    try {
      await onSave(next);
      setEditing(null);
    } catch (e) {
      setProblem((e as Error).message);
    }
  };
  const finish = () => {
    const text = draft.trim();
    if (editing === null) return;
    const next = editing === items.length ? [...items, text] : items.map((x, i) => (i === editing ? text : x));
    if (!text || (editing < items.length && text === items[editing])) return setEditing(null);
    void commit(next);
  };
  return (
    <Card title={title} style={{ flex: 1 }}>
      {hint && <Text style={[T.small, { marginTop: -8, marginBottom: 6 }]}>{hint}</Text>}
      {[...items, ...(editing === items.length ? [''] : [])].map((item, i) => (
        <View key={`${item}-${i}`} style={st.listRow}>
          {editing === i ? (
            <TextInput
              accessibilityLabel={`Modifier « ${item || 'nouvel élément'} »`}
              value={draft}
              onChangeText={setDraft}
              onSubmitEditing={finish}
              onBlur={finish}
              autoFocus
              maxLength={60}
              style={st.inline}
            />
          ) : (
            <Text style={[T.body, { flex: 1 }]}>{item}</Text>
          )}
          {editable && editing !== i && (
            <>
              <IconButton icon="pencil" tone="clear" label={`Modifier « ${item} »`} onPress={() => { setDraft(item); setEditing(i); }} />
              <IconButton icon="trash" tone="clear" label={`Supprimer « ${item} »`} onPress={() => void commit(items.filter((_, j) => j !== i))} />
            </>
          )}
        </View>
      ))}
      <ErrorLine text={problem} />
      {editable && editing === null && items.length < 40 && (
        <View style={{ marginTop: 12 }}>
          <Button label={add} icon="plus" onPress={() => { setDraft(''); setEditing(items.length); }} />
        </View>
      )}
    </Card>
  );
}

function Density({ value, editable, onSave }: { value: number; editable: boolean; onSave: (v: number) => Promise<void> }) {
  const [problem, setProblem] = useState<string | null>(null);
  const set = async (v: number) => {
    setProblem(null);
    try {
      await onSave(v);
    } catch (e) {
      setProblem((e as Error).message);
    }
  };
  return (
    <Card title="Densité minimale par commune">
      <View style={ui.row10}>
        {editable && <IconButton icon="minus" label="Diminuer le seuil" disabled={value <= 1} onPress={() => void set(value - 1)} />}
        <Text style={[T.h1, { minWidth: 50, textAlign: 'center' }]}>{value}</Text>
        {editable && <IconButton icon="plus" label="Augmenter le seuil" disabled={value >= 50} onPress={() => void set(value + 1)} />}
        <Text style={[T.body, { flex: 1 }]}>restaurants en ligne par commune avant de la considérer couverte (page Communes).</Text>
        <Icon name="map" size={22} color={colors.taupe} />
      </View>
      <ErrorLine text={problem} />
    </Card>
  );
}

const st = StyleSheet.create({
  navItem: { minHeight: 44, borderRadius: 14, paddingHorizontal: 14, justifyContent: 'center' },
  table: { backgroundColor: colors.blanc, borderWidth: 1, borderColor: A.line, borderRadius: 20, overflow: 'hidden' },
  tr: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: A.line },
  toggleRow: { flexDirection: 'row', alignItems: 'center', minHeight: 52, borderBottomWidth: 1, borderBottomColor: A.line },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 48, borderBottomWidth: 1, borderBottomColor: A.line },
  inline: { flex: 1, height: 40, borderRadius: 10, borderWidth: 2, borderColor: colors.orange, paddingHorizontal: 10, fontFamily: fonts.textSemi, fontSize: 15, color: colors.brun },
});
