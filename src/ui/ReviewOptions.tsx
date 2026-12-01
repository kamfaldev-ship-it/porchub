import { useState } from 'react';
import { Text } from 'react-native';
import type { Result } from '@/auth/backend';
import { Btn } from './Btn';
import { REVIEW_REASONS, ReportContent } from './ReportSheet';
import { Sheet } from './Sheet';
import { SheetHead, sheetText } from './SheetHead';

/** Signaler un avis ou bloquer son auteur (exigé par Apple pour les contenus publiés par les utilisateurs). */
type Props = { author: string; onReport: (reason: string) => Promise<Result>; onBlock: () => void; onClose: () => void };

export function ReviewOptions({ author, onReport, onBlock, onClose }: Props) {
  const [reporting, setReporting] = useState(false);
  return (
    // Une seule feuille dont le contenu change : enchaîner deux fenêtres est fragile sur iOS.
    <Sheet visible onClose={onClose}>
      {reporting ? (
        <ReportContent question={`Avis de ${author} : qu’est-ce qui ne va pas ?`} reasons={REVIEW_REASONS} onSend={onReport} onClose={onClose} />
      ) : (
        <>
          <SheetHead title={`Avis de ${author}`} onClose={onClose} />
          <Text style={sheetText.body}>Si tu bloques cette personne, tu ne verras plus ses avis. Tu pourras la débloquer depuis ton profil.</Text>
          <Btn label="Signaler cet avis" kind="outline" block onPress={() => setReporting(true)} />
          <Btn label={`Bloquer ${author}`} kind="danger" block onPress={() => { onBlock(); onClose(); }} />
        </>
      )}
    </Sheet>
  );
}
