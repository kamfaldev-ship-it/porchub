/** Messages de l'équipe (bouton « Avertir » de l'administration) : affichés à l'ouverture, un par un. */
import { usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { TeamNotice } from '@/data/remote';
import { server } from '@/data/server';
import { Btn } from '@/ui/Btn';
import { Mascot } from '@/ui/Mascot';
import { Sheet } from '@/ui/Sheet';
import { colors, fonts } from '@/ui/theme';
import { useMe } from './me';

export function TeamNotices() {
  const { me } = useMe();
  const path = usePathname();
  const owner = me.session;
  // Messages gardés avec le compte qui les a reçus : un autre compte ne les voit jamais.
  const [got, setGot] = useState<{ owner: string; list: TeamNotice[] } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!owner || !server().online) return;
    let alive = true;
    const check = () =>
      server()
        .notices()
        .then((list) => alive && setGot({ owner, list }));
    void check();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, [owner]);

  const list = got && got.owner === owner ? got.list : [];
  // L'administration a ses propres pages ; les messages s'affichent dans l'application.
  const current = path.startsWith('/admin') ? undefined : list[0];
  if (!current) return null;

  const done = async () => {
    setBusy(true);
    await server().seenNotice(current.id);
    setBusy(false);
    setGot((g) => (g ? { ...g, list: g.list.filter((n) => n.id !== current.id) } : g));
  };
  return (
    <Sheet visible onClose={() => void done()}>
      <View style={styles.head}>
        <Mascot mood="surpris" size={84} />
        <Text accessibilityRole="header" style={styles.title}>
          Message de l’équipe PorcHub
        </Text>
      </View>
      <Text style={styles.body}>{current.message}</Text>
      <Btn label={busy ? 'Un instant…' : 'J’ai compris'} block disabled={busy} onPress={() => void done()} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', gap: 6 },
  title: { fontFamily: fonts.display, fontSize: 24, color: colors.brun, textAlign: 'center' },
  body: { fontFamily: fonts.text, fontSize: 17, lineHeight: 25, color: colors.brunDoux, textAlign: 'center', marginBottom: 6 },
});
