import { useRef, useState } from 'react';
import type { Result } from '@/auth/backend';
import { server } from '@/data/server';
import { StyleSheet, Text, View } from 'react-native';
import { Btn } from './Btn';
import { Chip } from './Chip';
import { Sheet } from './Sheet';
import { SheetHead, sheetText } from './SheetHead';
import { colors, fonts } from './theme';

export const REPORT_REASONS = ['Spot fermé définitivement', 'Adresse fausse', 'Horaires ou prix faux', 'Contenu inapproprié', 'Autre problème'] as const;

export const REVIEW_REASONS = ['Propos insultants', 'Faux avis', 'Publicité ou spam', 'Photo choquante', 'Autre problème'] as const;

/**
 * Signalement d'un spot ou d'un avis. En mode test rien n'est envoyé, et l'écran le dit.
 * Monter ce composant seulement quand la feuille est ouverte, pour repartir de zéro.
 */
type Props = {
  question: string;
  reasons?: readonly string[];
  onSend: (reason: string) => Promise<Result>;
  onClose: () => void;
};

export function ReportSheet(props: Props) {
  return (
    <Sheet visible onClose={props.onClose}>
      <ReportContent {...props} />
    </Sheet>
  );
}

export function ReportContent({ question, reasons = REPORT_REASONS, onSend, onClose }: Props) {
  const [reason, setReason] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sending = useRef(false);
  const send = async () => {
    if (!reason || sending.current) return;
    sending.current = true;
    setError(null);
    const result = await onSend(reason);
    sending.current = false;
    if (result.ok) setDone(true);
    else setError(result.message);
  };
  const online = server().online;
  return (
    <>
      <SheetHead title={done ? (online ? 'Signalement envoyé' : 'Mode test') : 'Signaler un problème'} onClose={onClose} />
      {done ? (
        <>
          <Text style={sheetText.body}>{online ? 'Merci. Il a bien été enregistré.' : 'Ton signalement n’a pas été envoyé : le serveur n’est pas relié.'}</Text>
          <Btn label="Compris" block onPress={onClose} />
        </>
      ) : (
        <>
          <Text style={sheetText.body}>{question}</Text>
          <View style={styles.chips}>
            {reasons.map((r) => (
              <Chip key={r} label={r} on={r === reason} onPress={() => setReason(r)} />
            ))}
          </View>
          {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          <Btn label="Envoyer le signalement" block disabled={!reason} onPress={() => { void send(); }} />
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  error: { fontFamily: fonts.textBold, fontSize: 14, color: colors.rougeFonce },
});
