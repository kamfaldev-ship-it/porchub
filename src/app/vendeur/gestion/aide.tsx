import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { fullPhone } from '@/data/me';
import { SUPPORT } from '@/data/support';
import { Btn } from '@/ui/Btn';
import { Icon } from '@/ui/Icon';
import { colors, fonts } from '@/ui/theme';
import { Toast, useToast } from '@/ui/Toast';
import { pageText, Rows, VendorPage, vendorBack } from '@/ui/VendorPage';
import { vendorText } from '@/ui/VendorStep';

const QUESTIONS = [
  { q: 'Comment bien filmer ma vidéo ?', a: 'Tiens le téléphone à la verticale, près d’une lumière. Montre ton plat, tes prix et l’ambiance, en 15 à 30 secondes.' },
  { q: 'Comment changer mes horaires ?', a: 'Dans « Ma fiche », touche « Horaires », règle chaque jour puis « Enregistrer ». Pour fermer tout de suite, utilise l’interrupteur en haut de « Ma fiche ».' },
  { q: 'Comment changer mon menu ?', a: 'Dans « Ma fiche », touche « Menu et prix ». L’étoile choisit le plat mis en avant. N’oublie pas « Enregistrer ».' },
  { q: 'Comment répondre à un avis ?', a: 'Dans « Avis », touche « Répondre ». Ta réponse est publique ; tu peux la modifier ou la supprimer.' },
  { q: 'Pourquoi mon nouveau nom n’apparaît pas ?', a: 'On vérifie les changements de nom, de commune et d’adresse. L’ancienne version reste affichée en attendant.' },
  { q: 'Combien ça coûte ?', a: 'Rien : cette version de l’application est gratuite.' },
];

/** Vendeur 35 · Aide et contact */
export default function AideVendeur() {
  const [open, setOpen] = useState<string | null>(null);
  const toast = useToast();
  const contact = (number: string | null, url: (n: string) => string) => {
    if (!number) return toast.show('Le numéro du support sera ajouté avant le lancement.');
    Linking.openURL(url(number)).catch(() => toast.show('Impossible d’ouvrir cette application.'));
  };

  return (
    <VendorPage title="Aide" onBack={() => vendorBack('/vendeur/gestion/compte')}>
      <Text accessibilityRole="header" style={styles.heading}>{'Une question ?'}</Text>
      <Text style={pageText.body}>On te répondra en français, par e-mail, WhatsApp ou téléphone.</Text>
      <Btn label={`Écrire à ${SUPPORT.email}`} icon="msg" kind="dark" block onPress={() => Linking.openURL(`mailto:${SUPPORT.email}`).catch(() => toast.show(`Écris-nous à ${SUPPORT.email}`))} />
      <Btn label="Écrire sur WhatsApp" icon="msg" kind="wa" block onPress={() => contact(SUPPORT.whatsapp, (n) => `https://wa.me/${n.replace(/\D/g, '')}`)} />
      <Btn label={SUPPORT.phone ? `Appeler le ${fullPhone(SUPPORT.phone)}` : 'Appeler le support'} icon="phone" kind="outline" block onPress={() => contact(SUPPORT.phone, (n) => `tel:${n}`)} />
      <Toast message={toast.message} />
      <Text style={vendorText.sub}>Questions fréquentes</Text>
      <Rows>
        {QUESTIONS.map((item, i) => {
          const shown = open === item.q;
          return (
            <View key={item.q} style={i > 0 && styles.line}>
              <Pressable accessibilityRole="button" accessibilityLabel={item.q} accessibilityState={{ expanded: shown }} aria-expanded={shown} onPress={() => setOpen(shown ? null : item.q)} style={styles.question}>
                <Text style={styles.q}>{item.q}</Text>
                <View style={shown && { transform: [{ rotate: '90deg' }] }}>
                  <Icon name="chev-r" size={18} color={colors.taupe} />
                </View>
              </Pressable>
              {shown && <Text style={styles.a}>{item.a}</Text>}
            </View>
          );
        })}
      </Rows>
    </VendorPage>
  );
}

const styles = StyleSheet.create({
  heading: { fontFamily: fonts.display, fontSize: 28, color: colors.brun },
  line: { borderTopWidth: 1, borderTopColor: '#F4EDE0' },
  question: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingVertical: 8 },
  q: { flex: 1, fontFamily: fonts.textBold, fontSize: 15, color: colors.brun },
  a: { fontFamily: fonts.textSemi, fontSize: 14, lineHeight: 21, color: colors.brunDoux, paddingBottom: 14 },
});
