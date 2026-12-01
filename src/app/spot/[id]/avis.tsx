import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CRITERIA_NAMES, MAX_COMMENT, myReviewOf, saveReview } from '@/data/me';
import { Spot } from '@/data/spots';
import { server } from '@/data/server';
import { usePreferences } from '@/state/preferences';
import { useSpot, useSpots } from '@/state/spots';
import { back } from '@/nav';
import { useMe } from '@/state/me';
import { Btn } from '@/ui/Btn';
import { Icon, IconName } from '@/ui/Icon';
import { BackButton } from '@/ui/Onboarding';
import { SpotNotFound } from '@/ui/SpotNotFound';
import { StarsInput } from '@/ui/StarsInput';
import { TextField } from '@/ui/TextField';
import { Toast, useToast } from '@/ui/Toast';
import { colors, fonts } from '@/ui/theme';

const WORDS = ['Touche les étoiles', 'Mauvais', 'Bof', 'Correct', 'Très bien !', 'Excellent !'];

export default function EcrireAvis() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me, ready } = useMe();
  const spot = useSpot(id);
  if (!spot) return <SpotNotFound />;
  if (!ready) return <View style={styles.root} />;
  // Un avis demande un compte.
  if (!me.session) return <Redirect href={{ pathname: '/connexion', params: { avis: spot.id } }} />;
  return <Formulaire key={spot.id} spot={spot} />;
}

/** 13 · Écrire un avis (sert aussi à le modifier) */
function Formulaire({ spot }: { spot: Spot }) {
  const { me, apply } = useMe();
  const toast = useToast();
  const previous = myReviewOf(me, spot.id);
  const [stars, setStars] = useState(previous?.stars ?? 0);
  const [criteria, setCriteria] = useState(previous?.criteria ?? { Goût: 0, Portion: 0, Accueil: 0, Prix: 0 });
  const [text, setText] = useState(previous?.text ?? '');
  const [missing, setMissing] = useState(false);

  const { commune } = usePreferences();
  const { refresh } = useSpots();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const sending = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  const publish = async () => {
    if (sending.current) return;
    if (!stars) return setMissing(true);
    sending.current = true;
    setBusy(true);
    setFailure(null);
    const draft = { spotId: spot.id, stars, criteria, text };
    const result = await server().saveReview(draft, commune);
    sending.current = false;
    if (result.ok) {
      apply((m) => saveReview(m, draft, Date.now()));
      void refresh(); // la note du spot a changé
    }
    if (!alive.current) return;
    setBusy(false);
    if (!result.ok) return setFailure(result.message);
    router.replace({ pathname: '/spot/[id]/merci', params: { id: spot.id } });
  };
  const leave = () => (router.canGoBack() ? router.back() : back());
  const media = () => toast.show('Les photos et vidéos arriveront avec le stockage en ligne.');

  return (
    <SafeAreaView style={styles.root}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <View style={styles.header}>
          <BackButton onPress={leave} />
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={styles.title}>Ton avis</Text>
            <Text style={styles.subtitle}>{spot.name}</Text>
          </View>
        </View>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <View style={[styles.card, { alignItems: 'center', paddingVertical: 18 }]}>
            <Text style={styles.cardTitle}>Ta note globale</Text>
            <StarsInput label="Note globale" value={stars} onChange={(v) => { setStars(v); setMissing(false); }} size={40} width={46} />
            <Text style={styles.word}>{WORDS[stars]}</Text>
          </View>

          <View style={[styles.card, { paddingVertical: 4 }]}>
            {CRITERIA_NAMES.map((name, i) => (
              <View key={name} style={[styles.criterion, i > 0 && styles.line]}>
                <Text style={styles.criterionName}>{name}</Text>
                <StarsInput label={name} value={criteria[name]} onChange={(v) => setCriteria((c) => ({ ...c, [name]: v }))} />
              </View>
            ))}
          </View>

          <View>
            <Text style={styles.label}>Ton commentaire</Text>
            <TextField accessibilityLabel="Ton commentaire" placeholder="Qu’as-tu mangé ? Comment c’était ?" multiline maxLength={MAX_COMMENT} value={text} onChangeText={setText} style={styles.comment} />
            <Text style={styles.count}>{text.length} / {MAX_COMMENT}</Text>
          </View>

          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Media icon="camera" label="Ajouter une photo" onPress={media} />
            <Media icon="video" label="Ajouter une vidéo" onPress={media} />
          </View>
        </ScrollView>
        <View style={styles.footer}>
          <Toast message={toast.message} />
          {missing && <Text accessibilityRole="alert" style={styles.error}>Choisis d’abord ta note globale.</Text>}
          {failure && <Text accessibilityRole="alert" style={styles.error}>{failure}</Text>}
          <Btn label={busy ? 'Envoi…' : previous ? 'Enregistrer mon avis' : 'Publier mon avis'} block disabled={busy} onPress={() => { void publish(); }} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const Media = ({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.media}>
    <Icon name={icon} size={24} />
    <Text style={styles.mediaText}>{label}</Text>
  </Pressable>
);

const card = '0px 4px 14px rgba(58,26,20,0.08)';
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.creme },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  title: { fontFamily: fonts.display, fontSize: 24, color: colors.brun },
  subtitle: { fontFamily: fonts.textSemi, fontSize: 14, color: colors.taupe },
  body: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 20, gap: 20 },
  card: { backgroundColor: colors.blanc, borderRadius: 24, paddingHorizontal: 16, boxShadow: card },
  cardTitle: { fontFamily: fonts.display, fontSize: 18, color: colors.brun, marginBottom: 6 },
  word: { fontFamily: fonts.textBold, fontSize: 16, color: colors.orangeFonce, marginTop: 4 },
  // Sur les petits écrans, les étoiles passent sous le nom du critère.
  criterion: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', minHeight: 56, paddingVertical: 4 },
  line: { borderTopWidth: 1, borderTopColor: '#F4EDE0' },
  criterionName: { fontFamily: fonts.display, fontSize: 17, color: colors.brun },
  label: { fontFamily: fonts.textBold, fontSize: 14, color: colors.brun, marginBottom: 8 },
  comment: { minHeight: 120, borderRadius: 20, paddingTop: 14, paddingBottom: 14, textAlignVertical: 'top', fontFamily: fonts.text, fontSize: 16, lineHeight: 23 },
  count: { textAlign: 'right', fontFamily: fonts.textSemi, fontSize: 13, color: colors.taupe, marginTop: 4 },
  media: { flex: 1, minHeight: 76, borderWidth: 2, borderStyle: 'dashed', borderColor: '#B5A590', borderRadius: 20, alignItems: 'center', justifyContent: 'center', gap: 4, padding: 8 },
  mediaText: { fontFamily: fonts.textBold, fontSize: 14, color: colors.brun, textAlign: 'center' },
  footer: { backgroundColor: colors.creme, borderTopWidth: 1, borderTopColor: '#EFE5D3', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12, gap: 8 },
  error: { fontFamily: fonts.textBold, fontSize: 14, color: colors.rougeFonce, textAlign: 'center' },
});
