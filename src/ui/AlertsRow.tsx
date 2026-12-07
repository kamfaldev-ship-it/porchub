/** La ligne « Notifications » de la maquette, avec son interrupteur. */
import { router } from 'expo-router';
import { Linking, Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { BLOCKED, useAlerts } from '@/state/alerts';
import { useMe } from '@/state/me';
import { Icon } from './Icon';
import { colors, fonts } from './theme';
import { Toggle } from './Toggle';

export function AlertsRow({ style }: { style?: ViewStyle }) {
  const { me } = useMe();
  const { supported, on, busy, push, favs, setFavs, problem, setOn, sendTest } = useAlerts();
  const hint = !supported ? 'Indisponible sur cet appareil.' : !me.session ? 'Connecte-toi pour recevoir des alertes.' : on && push ? 'Alertes même quand l’application est fermée.' : 'Alertes seulement tant que l’application est ouverte.';

  return (
    <View style={style}>
      <View style={styles.row}>
        <Icon name="bell" color={colors.taupe} />
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>Notifications</Text>
          <Text style={styles.hint}>{hint}</Text>
        </View>
        {supported && !!me.session && <Toggle label="Notifications" value={on} onChange={(next) => { if (!busy) void setOn(next); }} />}
        {supported && !me.session && (
          <Pressable accessibilityRole="button" accessibilityLabel="Se connecter pour les notifications" onPress={() => router.push('/connexion')} style={styles.touch}>
            <Icon name="chev-r" size={20} color={colors.taupe} />
          </Pressable>
        )}
      </View>
      {on && push && (
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Mes favoris</Text>
            <Text style={styles.hint}>Nouvelles vidéos, ou spot indisponible.</Text>
          </View>
          <Toggle label="Alertes de mes favoris" value={favs} onChange={(next) => void setFavs(next)} />
        </View>
      )}
      {problem && <Text accessibilityRole="alert" style={styles.problem}>{problem}</Text>}
      {problem === BLOCKED && (
        <Pressable accessibilityRole="button" accessibilityLabel="Ouvrir les réglages du téléphone" onPress={() => { Linking.openSettings().catch(() => {}); }} style={styles.test}>
          <Text style={styles.link}>Ouvrir les réglages</Text>
        </Pressable>
      )}
      {on && (
        <Pressable accessibilityRole="button" accessibilityLabel="Envoyer une alerte d’essai" onPress={() => void sendTest()} style={styles.test}>
          <Text style={styles.link}>Envoyer une alerte d’essai</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 72, paddingVertical: 6 },
  label: { fontFamily: fonts.textSemi, fontSize: 16, color: colors.brun },
  hint: { fontFamily: fonts.text, fontSize: 13, lineHeight: 18, color: colors.taupe },
  touch: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  problem: { fontFamily: fonts.textBold, fontSize: 14, lineHeight: 20, color: colors.rougeFonce, paddingBottom: 10 },
  test: { minHeight: 44, justifyContent: 'center', paddingLeft: 36 },
  link: { fontFamily: fonts.textBold, fontSize: 14, color: colors.orangeFonce },
});
