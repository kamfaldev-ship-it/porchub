import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Duration, DURATIONS, durationLabel, MAX_DETAILS, MAX_TITLE, Offer, offerError, offerPrice, timeLeft } from '@/data/offers';
import { server } from '@/data/server';
import { useNow } from '@/state/useNow';
import { Btn } from '@/ui/Btn';
import { Chip } from '@/ui/Chip';
import { Icon } from '@/ui/Icon';
import { colors, fonts } from '@/ui/theme';
import { Field } from '@/ui/VendorStep';
import { cardShadow, pageText, SpaceGate, useSend, VendorPage, vendorBack } from '@/ui/VendorPage';

export default function OffreDuJour() {
  return <SpaceGate>{() => <Offre />}</SpaceGate>;
}

/** Vendeur · Offre du jour : une offre limitée dans le temps, vue sur la liste et sur la fiche, annoncée aux favoris. */
function Offre() {
  const now = useNow();
  const { busy, error, setError, send } = useSend();
  const [current, setCurrent] = useState<Offer | null | undefined>(undefined); // undefined : lecture en cours
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [price, setPrice] = useState('');
  const [hours, setHours] = useState<Duration>(6);
  const leave = () => vendorBack('/vendeur/gestion/fiche');
  const [reloads, setReloads] = useState(0);
  const reload = useCallback(() => setReloads((n) => n + 1), []);
  useEffect(() => {
    let alive = true;
    void server().myOffer().then((offer) => { if (alive) setCurrent(offer); });
    return () => { alive = false; };
  }, [reloads]);

  const live = current && current.endsAt > now.getTime() ? current : null;
  const publish = () => {
    const problem = offerError(title, details, price);
    if (problem) return setError(problem);
    void send(() => server().publishOffer(title.trim(), details.trim(), price.trim() ? Number(price) : null, hours), () => {
      setTitle(''); setDetails(''); setPrice('');
      reload();
    });
  };
  const stop = () => void send(() => server().stopOffer(), reload);

  return (
    <VendorPage
      title="Offre du jour"
      onBack={leave}
      footer={
        <>
          {error && <Text accessibilityRole="alert" style={pageText.error}>{error}</Text>}
          <Btn label={busy ? 'Envoi…' : live ? 'Remplacer mon offre' : 'Publier l’offre'} block disabled={busy} onPress={publish} />
        </>
      }>
      {live && (
        <View style={[styles.live, { boxShadow: cardShadow }]}>
          <View style={styles.liveHead}>
            <Icon name="zap" size={18} color={colors.orangeFonce} />
            <Text style={styles.kicker}>EN LIGNE · {(timeLeft(live.endsAt, now.getTime()) ?? '').toUpperCase()}</Text>
          </View>
          <Text style={styles.liveTitle}>{live.title}{offerPrice(live) ? ` · ${offerPrice(live)}` : ''}</Text>
          {!!live.details && <Text style={styles.liveDetails}>{live.details}</Text>}
          <Btn label="Arrêter l’offre" kind="outline" size="sm" disabled={busy} onPress={stop} />
        </View>
      )}
      <Text style={pageText.help}>Une offre limitée dans le temps attire les gourmands : elle apparaît sur la liste et sur ta fiche, et ceux qui t’ont en favori sont prévenus.</Text>
      <Field label="Ton offre" placeholder="Braisé -10 % ce soir" maxLength={MAX_TITLE} value={title} onChangeText={(t) => { setTitle(t); setError(null); }} />
      <Field label="Détail (facultatif)" placeholder="Sur place, jusqu’à épuisement" maxLength={MAX_DETAILS} multiline value={details} onChangeText={(t) => { setDetails(t); setError(null); }} />
      <Field label="Prix en francs (facultatif)" placeholder="2500" keyboardType="number-pad" maxLength={6} value={price} onChangeText={(t) => { setPrice(t.replace(/\D/g, '')); setError(null); }} />
      <View>
        <Text style={styles.label}>Elle dure</Text>
        <View style={styles.durations}>
          {DURATIONS.map((h) => <Chip key={h} label={durationLabel(h)} on={h === hours} onPress={() => setHours(h)} />)}
        </View>
      </View>
      {current === undefined && <Text style={pageText.help}>Lecture de ton offre en cours…</Text>}
    </VendorPage>
  );
}

const styles = StyleSheet.create({
  live: { backgroundColor: colors.peche, borderRadius: 20, borderWidth: 1.5, borderColor: colors.orange, padding: 16, gap: 8 },
  liveHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kicker: { fontFamily: fonts.textBold, fontSize: 12, letterSpacing: 1, color: colors.orangeFonce },
  liveTitle: { fontFamily: fonts.display, fontSize: 20, lineHeight: 24, color: colors.brun },
  liveDetails: { fontFamily: fonts.text, fontSize: 14, lineHeight: 20, color: colors.brunDoux },
  label: { fontFamily: fonts.textBold, fontSize: 14, color: colors.brun, marginBottom: 8 },
  durations: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
});
