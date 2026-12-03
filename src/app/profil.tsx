import { router } from 'expo-router';
import { ReactNode, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { auth } from '@/auth';
import { isServerId } from '@/data/remote';
import { server } from '@/data/server';
import { deleteAccount, favoriteCount, fullPhone, initials, MAX_NAME, myName, myReviews, rename, signOut, unblock } from '@/data/me';
import { goTo, openTab } from '@/nav';
import { useMe } from '@/state/me';
import { PREVIEW } from '@/states/preview';
import { usePreferences } from '@/state/preferences';
import { AlertsRow } from '@/ui/AlertsRow';
import { Btn } from '@/ui/Btn';
import { Icon, IconName } from '@/ui/Icon';
import { Loading } from '@/ui/Loading';
import { Mascot } from '@/ui/Mascot';
import { NameForm } from '@/ui/NameForm';
import { Sheet } from '@/ui/Sheet';
import { SheetHead, sheetText } from '@/ui/SheetHead';
import { Tabbar } from '@/ui/Tabbar';
import { colors, fonts } from '@/ui/theme';

export default function Profil() {
  return useMe().ready ? <Parametres /> : <Loading tab="Profil" />;
}

type Panel = 'nom' | 'bloques' | 'suppression' | null;

/** 18 · Profil et paramètres */
function Parametres() {
  const { me, apply } = useMe();
  const { commune } = usePreferences();
  const [panel, setPanel] = useState<Panel>(null);
  const [blockError, setBlockError] = useState<string | null>(null);
  const name = myName(me);
  const close = () => setPanel(null);

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.root}>
      <ScrollView contentContainerStyle={styles.body}>
        <Text accessibilityRole="header" style={styles.title}>Profil</Text>

        {me.session ? (
          <View style={[styles.card, styles.identity]}>
            <View style={styles.avatar}>
              {name ? <Text style={styles.initials}>{initials(name)}</Text> : <Icon name="user" size={28} />}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{name || 'Ton prénom'}</Text>
              <Text style={styles.muted}>{fullPhone(me.session)}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Modifier mon nom" onPress={() => setPanel('nom')} style={styles.pencil}>
              <Icon name="pencil" size={18} />
            </Pressable>
          </View>
        ) : (
          <View style={[styles.card, { alignItems: 'center', gap: 10 }]}>
            <Mascot mood="clin" size={90} />
            <Text style={styles.invite}>Connecte-toi pour publier des avis. La carte et les favoris marchent sans compte.</Text>
            <Btn label="Se connecter" block onPress={() => router.push('/connexion')} />
          </View>
        )}

        <View style={styles.stats}>
          {me.session && <Stat value={myReviews(me).length} label="avis" onPress={() => router.push('/mes-avis')} />}
          <Stat value={favoriteCount(me)} label="favoris" onPress={() => goTo('/favoris')} />
          {me.session && <Stat value={0} label="vidéos" />}
        </View>

        <View style={[styles.card, styles.rows]}>
          {me.session && <Row icon="star" label="Mes avis" onPress={() => router.push('/mes-avis')} />}
          <Row icon="home" label="Mon spot (vendeur)" onPress={() => router.push('/vendeur')} />
          <Row icon="pin" label="Ma commune" detail={commune} onPress={() => router.push('/onboarding/commune')} />
          <AlertsRow style={styles.line} />
          <Row icon="globe" label="Langue" detail="Français" />
          <View style={[styles.row, styles.line, { minHeight: 72 }]}>
            <Icon name="zap" color={colors.orangeFonce} />
            <View style={{ flex: 1 }}>
              <Text style={styles.rowLabel}>Mode léger</Text>
              <Text style={styles.hint}>Cache les vignettes et les photos, plus rapide sur réseau lent.</Text>
            </View>
            <Switch accessibilityLabel="Mode léger" value={me.lite} onValueChange={(lite) => apply((m) => ({ ...m, lite }))} trackColor={{ true: '#2E9E5B', false: colors.sable }} thumbColor={colors.blanc} />
          </View>
          {me.blocked.length > 0 && <Row icon="x" label="Personnes bloquées" detail={String(me.blocked.length)} onPress={() => setPanel('bloques')} />}
          <Row icon="help" label="Aide" onPress={() => router.push('/aide')} />
          <Row icon="list" label="Conditions d’utilisation" onPress={() => router.push('/conditions')} />
          <Row icon="lock" label="Confidentialité" onPress={() => router.push('/confidentialite')} />
          {PREVIEW && <Row icon="refresh" label="Écrans d’état (mode test)" onPress={() => router.push('/etats')} />}
          {me.session && (
            <Pressable accessibilityRole="button" accessibilityLabel="Se déconnecter" onPress={async () => {
              // Derniers favoris envoyés avant de partir, tant que la session est ouverte.
              if (me.listsDirty && me.listsOwner === me.session) {
                const sent = me.lists;
                if (await server().saveLibrary(sent)) apply((m) => (m.lists === sent ? { ...m, listsDirty: false } : m));
              }
              apply(signOut);
              await auth().signOut();
              router.push('/connexion');
            }} style={[styles.row, styles.line]}>
              <Icon name="logout" color={colors.rougeFonce} />
              <Text style={[styles.rowLabel, styles.danger]}>Se déconnecter</Text>
            </Pressable>
          )}
        </View>

        {me.session && (
          <Pressable accessibilityRole="button" accessibilityLabel="Supprimer mon compte" onPress={() => setPanel('suppression')} style={styles.delete}>
            <Text style={styles.deleteText}>Supprimer mon compte</Text>
          </Pressable>
        )}
      </ScrollView>
      <Tabbar active="Profil" onPress={(tab) => openTab(tab, 'Profil')} />

      {panel && (
        <Sheet visible onClose={close}>
          {panel === 'nom' && (
            <>
              <SheetHead title="Ton prénom" onClose={close} />
              <Text style={sheetText.body}>Il s’affiche avec tes avis.</Text>
              <NameForm
                label="Ton prénom"
                submit="Enregistrer"
                maxLength={MAX_NAME}
                initial={name}
                check={(v) => (v.trim() ? null : 'Écris ton prénom.')}
                onSubmit={async (v) => {
                  const result = await auth().saveName(v);
                  if (!result.ok) return result.message;
                  apply((m) => rename(m, v));
                  close();
                  return null;
                }}
              />
            </>
          )}
          {panel === 'bloques' && (
            <>
              <SheetHead title="Personnes bloquées" onClose={close} />
              {blockError && <Text accessibilityRole="alert" style={styles.failure}>{blockError}</Text>}
              {me.blocked.map((who) => (
                <Btn
                  key={who.id}
                  label={`Débloquer ${who.name}`}
                  kind="outline"
                  block
                  onPress={async () => {
                    setBlockError(null);
                    if (me.session && isServerId(who.id) && !(await server().unblock(who.id))) return setBlockError('Le déblocage a échoué. Vérifie ta connexion.');
                    apply((m) => unblock(m, who.id));
                  }}
                />
              ))}
              {me.blocked.length === 0 && <Text style={sheetText.body}>Plus personne n’est bloqué.</Text>}
            </>
          )}
          {panel === 'suppression' && (
            <>
              <SheetHead title="Supprimer ton compte ?" onClose={close} />
              <Text style={sheetText.body}>Ton compte, tes avis, tes favoris, tes listes et ton spot s’il y en a un seront effacés. Tu ne pourras pas les récupérer.</Text>
              <DeleteAccount onDone={() => { apply(deleteAccount); close(); }} />
              <Btn label="Annuler" block onPress={close} />
            </>
          )}
        </Sheet>
      )}
    </SafeAreaView>
  );
}

function DeleteAccount({ onDone }: { onDone: () => void }) {
  const { me, apply } = useMe();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const remove = async () => {
    setBusy(true);
    setError(null);
    const phone = me.session;
    const result = await auth().deleteAccount();
    if (!result.ok) {
      setBusy(false);
      return setError(result.message);
    }
    // La déconnexion du serveur a pu vider la session : on la rétablit le temps d'effacer les données.
    if (phone) apply((m) => ({ ...m, session: phone }));
    onDone();
  };
  return (
    <>
      {error && <Text accessibilityRole="alert" style={styles.failure}>{error}</Text>}
      <Btn label={busy ? 'Suppression…' : 'Supprimer définitivement'} kind="danger" block disabled={busy} onPress={remove} />
    </>
  );
}

function Stat({ value, label, onPress }: { value: number; label: string; onPress?: () => void }) {
  const content = (
    <>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.muted}>{label}</Text>
    </>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={`${value} ${label}`} onPress={onPress} style={[styles.card, styles.stat]}>{content}</Pressable>
  ) : (
    <View accessible accessibilityLabel={`${value} ${label}`} style={[styles.card, styles.stat]}>{content}</View>
  );
}

function Row({ icon, label, detail, onPress }: { icon: IconName; label: string; detail?: string; onPress?: () => void }) {
  const content: ReactNode = (
    <>
      <Icon name={icon} color={colors.taupe} />
      <Text style={styles.rowLabel}>{label}</Text>
      {detail && <Text style={styles.detail}>{detail}</Text>}
      {onPress && <Icon name="chev-r" size={20} color={colors.taupe} />}
    </>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={detail ? `${label} : ${detail}` : label} onPress={onPress} style={[styles.row, styles.line]}>{content}</Pressable>
  ) : (
    <View style={[styles.row, styles.line]}>{content}</View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.creme },
  body: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 16, gap: 16 },
  title: { fontFamily: fonts.display, fontSize: 30, color: colors.brun, paddingHorizontal: 4 },
  card: { backgroundColor: colors.blanc, borderRadius: 24, padding: 16, boxShadow: '0px 4px 14px rgba(58,26,20,0.08)' },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 28 },
  avatar: { width: 68, height: 68, borderRadius: 99, backgroundColor: colors.orange, borderWidth: 3, borderColor: colors.blanc, alignItems: 'center', justifyContent: 'center', boxShadow: '0px 4px 12px rgba(58,26,20,0.18)' },
  initials: { fontFamily: fonts.display, fontSize: 24, color: colors.brun },
  name: { fontFamily: fonts.display, fontSize: 22, color: colors.brun },
  muted: { fontFamily: fonts.textSemi, fontSize: 13, color: colors.taupe },
  pencil: { width: 44, height: 44, borderRadius: 99, borderWidth: 2, borderColor: colors.sable, alignItems: 'center', justifyContent: 'center' },
  invite: { fontFamily: fonts.textSemi, fontSize: 15, lineHeight: 22, color: colors.brunDoux, textAlign: 'center' },
  stats: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, alignItems: 'center', padding: 14, borderRadius: 22 },
  statValue: { fontFamily: fonts.display, fontSize: 28, color: colors.brun },
  rows: { paddingVertical: 4, paddingHorizontal: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingVertical: 6 },
  line: { borderBottomWidth: 1, borderBottomColor: '#F4EDE0' },
  rowLabel: { flex: 1, fontFamily: fonts.textSemi, fontSize: 16, color: colors.brun },
  detail: { fontFamily: fonts.textSemi, fontSize: 15, color: colors.taupe },
  hint: { fontFamily: fonts.text, fontSize: 13, lineHeight: 18, color: colors.taupe },
  failure: { fontFamily: fonts.textBold, fontSize: 14, color: colors.rougeFonce },
  danger: { fontFamily: fonts.textBold, color: colors.rougeFonce },
  delete: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  deleteText: { fontFamily: fonts.textBold, fontSize: 15, color: colors.rougeFonce, textDecorationLine: 'underline' },
});
