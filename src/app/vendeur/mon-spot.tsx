import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatPrice } from '@/data/logic';
import { fullPhone } from '@/data/me';
import { server } from '@/data/server';
import { DAY_LABELS, hoursLabel, MySpot, VENDOR_TYPES, WEEK } from '@/data/vendor';
import { back } from '@/nav';
import { useMe } from '@/state/me';
import { useSpots } from '@/state/spots';
import { useMySpot } from '@/state/useMySpot';
import { useMySpots } from '@/state/useMySpots';
import { useVendor } from '@/state/vendor';
import { Btn } from '@/ui/Btn';
import { Mascot, Mood } from '@/ui/Mascot';
import { BackButton } from '@/ui/Onboarding';
import { colors, fonts } from '@/ui/theme';

export default function MonSpot() {
  const { me, ready } = useMe();
  if (!ready) return <View style={styles.root} />;
  if (!me.session) return <Redirect href={{ pathname: '/vendeur/compte', params: { mode: 'connexion' } }} />;
  return <Suivi />;
}

/** Suivi du spot envoyé : en vérification, refusé ou en ligne. */
function Suivi() {
  const { envoye } = useLocalSearchParams<{ envoye?: string }>();
  const { spot, loading, retry } = useMySpot();
  const published = spot?.published;
  const { refresh } = useSpots();

  useEffect(() => {
    // Le spot vient d'être mis en ligne : la carte doit le connaître.
    if (published) void refresh();
  }, [published, refresh]);

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        <BackButton onPress={() => back('/profil')} />
        <Text accessibilityRole="header" style={styles.title}>Mon spot</Text>
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        {!server().online ? (
          <State mood="clin" title="Mode test" text="Aucun serveur n’est relié : le spot n’est envoyé nulle part." />
        ) : spot ? (
          <Found spot={spot} fresh={envoye === '1'} onCheck={retry} checking={loading} />
        ) : loading ? (
          <State mood="content" title="Un instant…" text="On cherche ton spot." />
        ) : spot === null ? (
          <>
            <State mood="fourchette" title="Pas encore de spot" text="Inscris-le en quelques minutes. C’est gratuit." />
            <Btn label="Inscrire mon spot" block onPress={() => router.replace('/vendeur/spot')} />
          </>
        ) : (
          <>
            <State mood="triste" title="Impossible de charger ton spot" text="Vérifie ta connexion. Si le problème reste, cette partie n’est peut-être pas encore activée sur le serveur." />
            <Btn label="Réessayer" block onPress={retry} />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Found({ spot, fresh, checking, onCheck }: { spot: MySpot; fresh: boolean; checking: boolean; onCheck: () => void }) {
  const { begin } = useVendor();
  const { spots } = useMySpots();
  const d = spot.draft;
  const refused = !spot.published && !!spot.refusal;
  const edit = () => {
    begin(d, false);
    router.push('/vendeur/spot');
  };

  return (
    <>
      {spot.published ? (
        <State mood="content" title="Ton spot est en ligne !" text="Les clients le voient sur la carte et dans la liste." />
      ) : refused ? (
        <State mood="triste" title="À corriger" text={spot.refusal} />
      ) : (
        <State mood="clin" title={fresh ? 'Bravo, c’est envoyé !' : 'En attente de vérification'} text="On vérifie ton spot avant de le mettre sur la carte. En attendant, les clients ne le voient pas." />
      )}

      <View style={styles.card}>
        <Text style={styles.name}>{d.name}</Text>
        <Text style={styles.line}>{[VENDOR_TYPES.find((t) => t.type === d.type)?.label, d.commune].filter(Boolean).join(' · ')}</Text>
        <Text style={styles.line}>{[d.address, d.landmark].filter(Boolean).join(' · ')}</Text>
        <Text style={styles.line}>{formatPrice(Number(d.priceMin))} – {formatPrice(Number(d.priceMax))} F</Text>
        <Text style={styles.line}>{d.phone ? `Numéro pour les clients : ${fullPhone(d.phone)}` : 'Aucun numéro pour les clients'}</Text>
        <View style={styles.hours}>
          {WEEK.map((i) => (
            <View key={i} style={styles.day}>
              <Text style={styles.line}>{DAY_LABELS[i]}</Text>
              <Text style={styles.line}>{hoursLabel(d.hours[i])}</Text>
            </View>
          ))}
        </View>
      </View>

      {spot.published ? (
        <>
          <Btn label="Gérer mon spot" block onPress={() => router.push('/vendeur/gestion')} />
          <Btn label="Voir ma fiche" kind="outline" block onPress={() => router.push({ pathname: '/spot/[id]', params: { id: spot.id } })} />
          <Btn label="Mes vidéos" icon="video" kind="ghost" block onPress={() => router.push('/vendeur/video/galerie')} />
        </>
      ) : (
        <>
          <Btn label="Mes vidéos" icon="video" kind={refused ? 'outline' : 'primary'} block onPress={() => router.push('/vendeur/video/galerie')} />
          <Btn label={refused ? 'Corriger et renvoyer' : 'Modifier'} icon="pencil" kind={refused ? 'primary' : 'outline'} block onPress={edit} />
          <Btn label={checking ? 'Vérification…' : 'Actualiser'} kind="ghost" block disabled={checking} onPress={onCheck} />
        </>
      )}
      <Btn label={spots && spots.length > 1 ? `Mes spots (${spots.length})` : 'Ajouter un autre spot'} icon="map" kind="outline" block onPress={() => router.push('/vendeur/spots')} />
    </>
  );
}

const State = ({ mood, title, text }: { mood: Mood; title: string; text: string }) => (
  <View style={styles.state}>
    <Mascot mood={mood} size={110} />
    <Text accessibilityRole="header" style={styles.stateTitle}>{title}</Text>
    <Text style={styles.stateText}>{text}</Text>
  </View>
);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.creme },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, width: '100%', maxWidth: 430, alignSelf: 'center' },
  title: { flex: 1, fontFamily: fonts.display, fontSize: 24, color: colors.brun },
  body: { paddingHorizontal: 20, paddingBottom: 24, gap: 14, width: '100%', maxWidth: 430, alignSelf: 'center' },
  state: { alignItems: 'center', gap: 8, paddingVertical: 8 },
  stateTitle: { fontFamily: fonts.display, fontSize: 26, lineHeight: 30, textAlign: 'center', color: colors.brun },
  stateText: { fontFamily: fonts.textSemi, fontSize: 16, lineHeight: 23, textAlign: 'center', color: colors.brunDoux },
  card: { backgroundColor: colors.blanc, borderRadius: 24, padding: 18, gap: 4, boxShadow: '0px 4px 14px rgba(58,26,20,0.08)' },
  name: { fontFamily: fonts.display, fontSize: 22, color: colors.brun },
  line: { fontFamily: fonts.textSemi, fontSize: 15, lineHeight: 22, color: colors.brunDoux },
  hours: { marginTop: 8, borderTopWidth: 1, borderTopColor: '#F4EDE0', paddingTop: 8 },
  day: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
});
