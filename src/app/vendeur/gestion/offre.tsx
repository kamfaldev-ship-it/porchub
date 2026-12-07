import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatPrice } from '@/data/logic';
import { discountLabel, Duration, DURATIONS, durationLabel, MAX_DETAILS, MAX_TITLE, Offer, offerAmounts, offerError, OfferInput, priceChange, QUICK_DISCOUNTS, timeLeft } from '@/data/offers';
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
  const [mode, setMode] = useState<OfferInput['mode']>('reduction');
  const [discount, setDiscount] = useState('');
  const [oldPrice, setOldPrice] = useState('');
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
    const input: OfferInput = { title, details, mode, discount, oldPrice, price };
    const problem = offerError(input);
    if (problem) return setError(problem);
    void send(() => server().publishOffer({ title: title.trim(), details: details.trim(), ...offerAmounts(input) }, hours), () => {
      setTitle(''); setDetails(''); setDiscount(''); setOldPrice(''); setPrice('');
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
          <Text style={styles.liveTitle}>{live.title}</Text>
          <Text style={styles.liveAmount}>{discountLabel(live)}{priceChange(live) ? `  ·  ${priceChange(live)}` : ''}</Text>
          {!!live.details && <Text style={styles.liveDetails}>{live.details}</Text>}
          <Btn label="Arrêter l’offre" kind="outline" size="sm" disabled={busy} onPress={stop} />
        </View>
      )}
      <Text style={pageText.help}>Dis clairement ce que le client gagne, en francs : « -1 000 F » ou « de 5 000 à 4 000 F » parle plus qu’un pourcentage. Ceux qui t’ont en favori sont prévenus.</Text>
      <Field label="Ce qui est en promotion" placeholder="Menu du soir" maxLength={MAX_TITLE} value={title} onChangeText={(t) => { setTitle(t); setError(null); }} />
      <View>
        <Text style={styles.label}>Ton avantage</Text>
        <View style={styles.durations}>
          <Chip label="Réduction en francs" on={mode === 'reduction'} onPress={() => { setMode('reduction'); setError(null); }} />
          <Chip label="Ancien / nouveau prix" on={mode === 'prix'} onPress={() => { setMode('prix'); setError(null); }} />
        </View>
      </View>
      {mode === 'reduction' ? (
        <View style={{ gap: 10 }}>
          <View style={styles.durations}>
            {QUICK_DISCOUNTS.map((n) => <Chip key={n} label={`-${formatPrice(n)} F`} on={discount === String(n)} onPress={() => { setDiscount(String(n)); setError(null); }} />)}
          </View>
          <Field label="Ou une autre réduction, en francs" placeholder="1500" keyboardType="number-pad" maxLength={6} value={discount} onChangeText={(t) => { setDiscount(t.replace(/\D/g, '')); setError(null); }} />
        </View>
      ) : (
        <>
          <Field label="Ancien prix (francs)" placeholder="5000" keyboardType="number-pad" maxLength={6} value={oldPrice} onChangeText={(t) => { setOldPrice(t.replace(/\D/g, '')); setError(null); }} />
          <Field label="Nouveau prix (francs)" placeholder="4000" keyboardType="number-pad" maxLength={6} value={price} onChangeText={(t) => { setPrice(t.replace(/\D/g, '')); setError(null); }} />
        </>
      )}
      <Field label="Détail (facultatif)" placeholder="Sur place, jusqu’à épuisement" maxLength={MAX_DETAILS} multiline value={details} onChangeText={(t) => { setDetails(t); setError(null); }} />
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
  liveAmount: { fontFamily: fonts.display, fontSize: 22, lineHeight: 26, color: colors.orangeFonce },
  liveDetails: { fontFamily: fonts.text, fontSize: 14, lineHeight: 20, color: colors.brunDoux },
  label: { fontFamily: fonts.textBold, fontSize: 14, color: colors.brun, marginBottom: 8 },
  durations: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
});
