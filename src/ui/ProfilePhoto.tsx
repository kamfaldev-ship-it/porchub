import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAvatar } from '@/state/avatar';
import { Btn } from './Btn';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import { SheetHead, sheetText } from './SheetHead';
import { colors, fonts } from './theme';

type Props = {
  /** Initiales montrées tant qu'il n'y a pas de photo ; vide : une silhouette. */
  initials?: string;
  size?: number;
};

/** Pastille de profil : la photo de la personne (ou ses initiales), qu'on touche pour la changer ou la retirer. */
export function ProfilePhoto({ initials, size = 68 }: Props) {
  const { uri, busy, error, choose, remove } = useAvatar();
  const [open, setOpen] = useState(false);
  const [broken, setBroken] = useState<string | null>(null);
  const shown = uri && broken !== uri ? uri : null;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={shown ? 'Changer ma photo de profil' : 'Ajouter une photo de profil'}
        onPress={() => setOpen(true)}
        style={[styles.avatar, { width: size, height: size }]}>
        {shown ? (
          <Image source={{ uri: shown }} onError={() => setBroken(shown)} accessibilityIgnoresInvertColors style={styles.photo} />
        ) : initials ? (
          <Text style={[styles.initials, { fontSize: size * 0.36 }]}>{initials}</Text>
        ) : (
          <Icon name="user" size={size * 0.42} />
        )}
        <View style={styles.badge} pointerEvents="none">
          <Icon name="camera" size={13} color={colors.blanc} />
        </View>
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)}>
        <SheetHead title="Ma photo" onClose={() => setOpen(false)} />
        <Text style={sheetText.body}>Tu es la seule personne à voir cette photo, avec l’équipe PorcHub si tu nous écris.</Text>
        {error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
        <Btn label={busy ? 'Envoi…' : shown ? 'Choisir une autre photo' : 'Choisir une photo'} icon="camera" block disabled={busy} onPress={() => { void choose(); }} />
        {shown && <Btn label="Retirer ma photo" kind="danger" block disabled={busy} onPress={() => { void remove(); }} />}
        <Btn label="Fermer" kind="ghost" block onPress={() => setOpen(false)} />
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  avatar: { borderRadius: 99, backgroundColor: colors.orange, borderWidth: 3, borderColor: colors.blanc, alignItems: 'center', justifyContent: 'center', boxShadow: '0px 4px 12px rgba(58,26,20,0.18)' },
  photo: { width: '100%', height: '100%', borderRadius: 99 },
  initials: { fontFamily: fonts.display, color: colors.brun },
  badge: { position: 'absolute', right: -4, bottom: -4, width: 24, height: 24, borderRadius: 99, backgroundColor: colors.brun, borderWidth: 2, borderColor: colors.blanc, alignItems: 'center', justifyContent: 'center' },
  error: { fontFamily: fonts.textBold, fontSize: 14, lineHeight: 20, color: colors.rougeFonce },
});
