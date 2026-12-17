import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { auth } from '@/auth';
import { checkCode, checkCodes, checkName, checkOtp, checkPhones, CodeStep, DigitsField, ModeSwitch, NameField, openSupport, PhoneField, TextLink, useAction, useCooldown } from '@/auth/credentials';
import type { Result } from '@/auth/backend';
import { isValidPhone, phoneDigits, signIn } from '@/data/me';
import { useMe } from '@/state/me';
import { colors, fonts } from '@/ui/theme';
import { Note, VendorStep, vendorText } from '@/ui/VendorStep';

/**
 * Vendeur 02 · Compte vendeur : numéro WhatsApp + code à 4 chiffres (comme une application bancaire).
 *   - pas connecté : création (prénom, numéro ×2, code ×2, puis le code à 6 chiffres reçu sur WhatsApp quand le serveur
 *     le demande) ou connexion (numéro, code) ;
 *   - connecté en client, sans code : il choisit son code, et son compte devient aussi vendeur ;
 *   - connecté avec un code : directement son spot.
 */
export default function CompteVendeur() {
  const { me, ready } = useMe();
  const [hasCode, setHasCode] = useState<boolean | null>(null);
  const session = me.session;
  useEffect(() => {
    if (!session) return;
    let alive = true;
    auth().aUnCode().then((v) => { if (alive) setHasCode(v ?? false); });
    return () => { alive = false; };
  }, [session]);

  if (!ready || (session && hasCode === null)) return <View style={{ flex: 1, backgroundColor: colors.creme }} />;
  if (session && hasCode) return <Redirect href="/vendeur/mon-spot" />;
  if (session) return <ChoisirCode />;
  return <SansCompte />;
}

const leave = () => (router.canGoBack() ? router.back() : router.replace('/vendeur'));

function SansCompte() {
  const params = useLocalSearchParams<{ mode?: string; numero?: string }>();
  const [returning, setReturning] = useState(params.mode === 'connexion');
  const { apply } = useMe();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState(() => phoneDigits(params.numero ?? ''));
  const [again, setAgain] = useState('');
  const [code, setCode] = useState('');
  const [codeAgain, setCodeAgain] = useState('');
  const [etape, setEtape] = useState<'infos' | 'code'>('infos');
  const [otp, setOtp] = useState('');
  const { left, start } = useCooldown();
  const { busy, error, raison, run, clear } = useAction();
  const edit = (set: (v: string) => void) => (v: string) => { set(v); clear(); };

  /** Compte à créer : si le serveur veut un code, on le demande sur WhatsApp et on passe à l'étape « code ». */
  const creer = async (preuve?: string): Promise<Result> => {
    const r = preuve ? await auth().vendeurCreer(phone, name.trim(), code, preuve) : await auth().vendeurCreer(phone, name.trim(), code);
    if (r.ok || r.raison !== 'code-whatsapp') return r;
    const envoi = await auth().demanderCode(phone, 'creation');
    if (!envoi.ok) return envoi;
    if (!envoi.envoye) return auth().vendeurCreer(phone, name.trim(), code);
    setOtp('');
    setEtape('code');
    start();
    return { ok: false, message: '', raison: 'code-whatsapp' }; // pas une erreur : message vide, rien ne s'affiche
  };
  const created = () => {
    apply((m) => ({ ...signIn(m, phone), names: { ...m.names, [phone]: name.trim() } }));
    router.replace('/vendeur/spot');
  };
  const resend = () =>
    run(null, async () => {
      const envoi = await auth().demanderCode(phone, 'creation');
      if (envoi.ok) { setOtp(''); start(); return { ok: false, message: '', raison: 'code-whatsapp' }; }
      return envoi;
    }, () => {});

  const submit = () =>
    etape === 'code'
      ? run(checkOtp(otp), () => creer(otp), created)
      : returning
      ? run(
          (isValidPhone(phone) ? null : 'Entre un numéro à 10 chiffres qui commence par 0.') ?? checkCode(code),
          () => auth().vendeurConnexion(phone, code),
          () => {
            apply((m) => signIn(m, phone));
            router.replace('/vendeur/mon-spot');
          },
        )
      : run(checkName(name) ?? checkPhones(phone, again) ?? checkCodes(code, codeAgain), () => creer(), created);

  return (
    <VendorStep
      title={returning ? 'Connexion vendeur' : etape === 'code' ? 'Ton numéro' : 'Ton compte'}
      step={returning ? undefined : 1}
      heading={returning ? 'Content de te revoir.' : etape === 'code' ? 'Vérifie ton numéro.' : 'On commence par ton compte.'}
      onBack={etape === 'code' ? () => { setEtape('infos'); setOtp(''); clear(); } : leave}
      error={error}
      action={{ label: busy ? 'Un instant…' : returning ? 'Me connecter' : etape === 'code' ? 'Valider le code' : 'Créer mon compte', disabled: busy, onPress: () => { void submit(); } }}>
      {etape === 'infos' && <ModeSwitch login={returning} createLabel="Inscription" loginLabel="Connexion" onChange={(v) => { setReturning(v); clear(); }} />}
      {etape === 'code' ? (
        <CodeStep phone={phone} otp={otp} onChange={edit(setOtp)} onSubmit={() => { void submit(); }} left={left} onResend={() => { void resend(); }} busy={busy} onBack={() => { setEtape('infos'); setOtp(''); clear(); }} />
      ) : returning ? (
        <>
          <Text style={vendorText.body}>Ton numéro et ton code à 4 chiffres : tu retrouves ton spot, tes vidéos et tes avis.</Text>
          <PhoneField label="Ton numéro WhatsApp" value={phone} onChange={edit(setPhone)} />
          <DigitsField label="Ton code à 4 chiffres" value={code} onChange={edit(setCode)} onSubmit={() => { void submit(); }} />
          {(raison === 'bloque' || error) && (
            <View>
              <TextLink label="Code oublié ? J’ai un code de récupération" onPress={() => router.push({ pathname: '/recuperation', params: { numero: phone } })} />
              <TextLink label="Demander un code à l’équipe" onPress={() => openSupport(`j’ai oublié mon code vendeur, mon numéro est le ${phone}.`)} />
            </View>
          )}
        </>
      ) : (
        <>
          <Text style={vendorText.body}>Ton numéro WhatsApp, et un code à 4 chiffres pour ouvrir ton espace, comme pour ta banque.</Text>
          <NameField value={name} onChange={edit(setName)} />
          <PhoneField label="Ton numéro WhatsApp" value={phone} onChange={edit(setPhone)} />
          <PhoneField label="Confirme ton numéro WhatsApp" value={again} onChange={edit(setAgain)} />
          <DigitsField label="Choisis ton code à 4 chiffres" value={code} onChange={edit(setCode)} />
          <DigitsField label="Confirme ton code" value={codeAgain} onChange={edit(setCodeAgain)} onSubmit={() => { void submit(); }} />
          <Note icon="shield">Ce numéro ne s’affiche pas sur ta fiche. À l’étape suivante, tu pourras en donner un pour les clients. Évite 1234 ou 0000.</Note>
        </>
      )}
      {!auth().online && <Text style={styles.test}>Mode test : rien ne part au serveur.</Text>}
    </VendorStep>
  );
}

/** Déjà connecté (compte client) : il choisit son code pour ouvrir l'espace vendeur. */
function ChoisirCode() {
  const [code, setCode] = useState('');
  const [again, setAgain] = useState('');
  const { busy, error, run, clear } = useAction();
  const submit = () => run(checkCodes(code, again), () => auth().definirCode(code), () => router.replace('/vendeur/spot'));
  return (
    <VendorStep
      title="Ton code"
      step={1}
      heading="Protège ton espace vendeur."
      onBack={leave}
      error={error}
      action={{ label: busy ? 'Un instant…' : 'Valider mon code', disabled: busy, onPress: () => { void submit(); } }}>
      <Text style={vendorText.body}>Ton spot sera lié à ce compte. Choisis un code à 4 chiffres : il te sera demandé pour te reconnecter.</Text>
      <DigitsField label="Choisis ton code à 4 chiffres" value={code} onChange={(v) => { setCode(v); clear(); }} />
      <DigitsField label="Confirme ton code" value={again} onChange={(v) => { setAgain(v); clear(); }} onSubmit={() => { void submit(); }} />
      <Note icon="shield">Évite 1234 ou 0000. Ne le donne à personne, même à l’équipe PorcHub.</Note>
    </VendorStep>
  );
}

const styles = StyleSheet.create({
  test: { fontFamily: fonts.textBold, fontSize: 13, color: colors.orangeFonce, textAlign: 'center' },
});
