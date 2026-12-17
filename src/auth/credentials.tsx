/**
 * Champs et contrôles partagés par les écrans de connexion (client, vendeur, récupération, équipe).
 * Clients : prénom + numéro WhatsApp saisi deux fois. Vendeurs : en plus, un code à 4 chiffres saisi deux fois.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { formatPhone, isValidPhone, MAX_NAME, phoneDigits } from '@/data/me';
import { SUPPORT } from '@/data/support';
import { TextField } from '@/ui/TextField';
import { colors, fonts } from '@/ui/theme';
import type { Raison, Result } from './backend';

/* ---------- Contrôles (fonctions pures, testées) ---------- */

export function checkName(name: string) {
  return name.trim() ? null : 'Écris ton prénom.';
}

export function checkPhones(phone: string, again: string) {
  if (!isValidPhone(phone)) return 'Entre un numéro à 10 chiffres qui commence par 0.';
  if (again !== phone) return 'Les deux numéros ne sont pas pareils. Vérifie-les.';
  return null;
}

export function checkCode(code: string) {
  return /^\d{4}$/.test(code) ? null : 'Ton code doit avoir 4 chiffres.';
}

/** Même règle que la fonction « compte » : 0000, 1234, 9876… sont refusés. */
export function easyCode(code: string) {
  const d = [...code].map(Number);
  const steps = d.slice(1).map((x, i) => x - d[i]);
  return [0, 1, -1].some((s) => steps.every((p) => p === s));
}

/** Nouveau code, saisi deux fois. */
export function checkCodes(code: string, again: string) {
  return checkCode(code) ?? (easyCode(code) ? 'Ce code est trop facile à deviner (1234, 0000…). Choisis-en un autre.' : null) ?? (again !== code ? 'Les deux codes ne sont pas pareils.' : null);
}

/** Contact du support : WhatsApp si le numéro est connu, sinon e-mail. */
export function openSupport(about: string) {
  const text = encodeURIComponent(`Bonjour PorcHub, ${about}`);
  const url = SUPPORT.whatsapp ? `https://wa.me/${SUPPORT.whatsapp.replace(/\D/g, '')}?text=${text}` : `mailto:${SUPPORT.email}?subject=${encodeURIComponent('Mon compte PorcHub')}&body=${text}`;
  Linking.openURL(url).catch(() => {});
}

/* ---------- Action en cours : un seul envoi à la fois, rien ne bouge si l'écran est fermé ---------- */

export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [raison, setRaison] = useState<Raison | null>(null);
  const running = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  /** `problem` : erreur de saisie trouvée avant l'envoi. `onDone` n'est appelé qu'en cas de réussite. */
  const run = async (problem: string | null, work: () => Promise<Result>, onDone: () => void) => {
    if (running.current) return;
    if (problem) {
      setError(problem);
      setRaison(null);
      return;
    }
    running.current = true;
    setBusy(true);
    setError(null);
    setRaison(null);
    try {
      const result = await work();
      if (!alive.current) return;
      if (result.ok) return onDone();
      setError(result.message);
      setRaison(result.raison ?? null);
    } finally {
      running.current = false;
      if (alive.current) setBusy(false);
    }
  };
  const clear = () => { setError(null); setRaison(null); };
  return { busy, error, raison, run, clear };
}

/** Compte à rebours avant de pouvoir redemander un code (60 s par défaut). */
export function useCooldown() {
  const [left, setLeft] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const start = useCallback((seconds = 60) => {
    if (timer.current) clearInterval(timer.current);
    setLeft(seconds);
    timer.current = setInterval(() => {
      setLeft((l) => {
        if (l <= 1 && timer.current) { clearInterval(timer.current); timer.current = null; }
        return Math.max(l - 1, 0);
      });
    }, 1000);
  }, []);
  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);
  return { left, start };
}

/** Six chiffres exactement. */
export const checkOtp = (otp: string) => (/^\d{6}$/.test(otp) ? null : 'Le code a 6 chiffres.');

/* ---------- Champs ---------- */

export function NameField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <View>
      <Text style={styles.label}>Ton prénom</Text>
      <TextField
        accessibilityLabel="Ton prénom"
        placeholder="Aya"
        autoCapitalize="words"
        autoComplete="given-name"
        textContentType="givenName"
        maxLength={MAX_NAME}
        value={value}
        onChangeText={onChange}
      />
    </View>
  );
}

export function PhoneField({ label, value, onChange, onSubmit, hint }: { label: string; value: string; onChange: (v: string) => void; onSubmit?: () => void; hint?: string }) {
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        <View style={styles.prefix}>
          <Text style={styles.prefixText}>+225</Text>
        </View>
        <TextField
          accessibilityLabel={label}
          placeholder="07 00 00 00 00"
          keyboardType="number-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          value={formatPhone(value)}
          maxLength={14}
          onChangeText={(t) => onChange(phoneDigits(t))}
          onSubmitEditing={onSubmit}
          style={{ flex: 1, minWidth: 0 }}
        />
      </View>
      {hint && <Text style={styles.hint}>{hint}</Text>}
    </View>
  );
}

/** Code à 4 chiffres (masqué), ou code de récupération à 6 chiffres (visible). */
export function DigitsField({ label, value, onChange, length = 4, onSubmit }: { label: string; value: string; onChange: (v: string) => void; length?: 4 | 6; onSubmit?: () => void }) {
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <TextField
        accessibilityLabel={label}
        placeholder={length === 4 ? '• • • •' : '6 chiffres'}
        keyboardType="number-pad"
        secureTextEntry={length === 4}
        autoComplete={length === 4 ? 'off' : 'one-time-code'}
        textContentType={length === 4 ? 'none' : 'oneTimeCode'}
        maxLength={length}
        value={value}
        onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, length))}
        onSubmitEditing={onSubmit}
        style={length === 4 ? styles.pin : undefined}
      />
    </View>
  );
}

/** Étape « code reçu sur WhatsApp » : explication, champ à 6 chiffres, renvoi (après le compte à rebours) et retour. */
export function CodeStep({ phone, otp, onChange, onSubmit, left, onResend, onBack, busy, label = 'Code reçu sur WhatsApp' }: { phone: string; otp: string; onChange: (v: string) => void; onSubmit: () => void; left: number; onResend: () => void; onBack: () => void; busy?: boolean; label?: string }) {
  return (
    <View>
      <Text style={styles.codeIntro}>Un code à 6 chiffres vient d’être envoyé sur WhatsApp au +225 {formatPhone(phone)}. Il est valable 10 minutes.</Text>
      <DigitsField label={label} length={6} value={otp} onChange={onChange} onSubmit={onSubmit} />
      <TextLink label={left > 0 ? `Renvoyer le code (${left} s)` : 'Renvoyer le code'} disabled={busy || left > 0} onPress={onResend} />
      <TextLink label="Changer de numéro" disabled={busy} onPress={onBack} />
    </View>
  );
}

/** Deux onglets : « Créer un compte » / « Me connecter ». */
export function ModeSwitch({ login, onChange, loginLabel = 'Me connecter', createLabel = 'Créer un compte' }: { login: boolean; onChange: (login: boolean) => void; loginLabel?: string; createLabel?: string }) {
  const tab = (label: string, on: boolean, value: boolean) => (
    <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label} onPress={() => onChange(value)} style={[styles.tab, on && styles.tabOn]}>
      <Text style={[styles.tabText, on && styles.tabTextOn]}>{label}</Text>
    </Pressable>
  );
  return <View accessibilityRole="tablist" style={styles.tabs}>{tab(createLabel, !login, false)}{tab(loginLabel, login, true)}</View>;
}

/** Lien discret (texte orange foncé, zone de toucher de 44 px). */
export function TextLink({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={styles.link}>
      <Text style={styles.linkText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  label: { fontFamily: fonts.textBold, fontSize: 14, color: colors.brun, marginBottom: 8 },
  codeIntro: { fontFamily: fonts.text, fontSize: 16, lineHeight: 24, color: colors.brunDoux, marginBottom: 14 },
  hint: { fontFamily: fonts.text, fontSize: 13, lineHeight: 19, color: colors.taupe, marginTop: 6 },
  row: { flexDirection: 'row', gap: 10 },
  prefix: { height: 56, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 18, borderWidth: 2, borderColor: colors.sable, backgroundColor: colors.blanc },
  prefixText: { fontFamily: fonts.textBold, fontSize: 17, color: colors.brun },
  pin: { fontSize: 24, letterSpacing: 12, textAlign: 'center' },
  tabs: { flexDirection: 'row', backgroundColor: colors.sable, borderRadius: 99, padding: 4, gap: 4 },
  tab: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 99 },
  tabOn: { backgroundColor: colors.blanc },
  tabText: { fontFamily: fonts.textBold, fontSize: 15, color: colors.taupe },
  tabTextOn: { color: colors.brun },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  linkText: { fontFamily: fonts.textBold, fontSize: 15, color: colors.orangeFonce, textAlign: 'center' },
});
