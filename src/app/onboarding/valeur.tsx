import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { usePreferences } from '@/state/preferences';
import { Btn } from '@/ui/Btn';
import { Mascot } from '@/ui/Mascot';
import { Dots, Screen, text } from '@/ui/Onboarding';
import { colors, fonts } from '@/ui/theme';

/** 02 · Proposition de valeur */
export default function Valeur() {
  const { update } = usePreferences();
  const skip = () => {
    update({ onboarded: true });
    if (router.canDismiss()) router.dismissAll();
    router.replace('/accueil');
  };
  return (
    <Screen>
      <Pressable accessibilityRole="button" accessibilityLabel="Passer" onPress={skip} style={styles.skip}>
        <Text style={styles.skipText}>Passer</Text>
      </Pressable>
      <View style={styles.center}>
        <View style={styles.blob}>
          <Mascot mood="fourchette" size={240} live />
        </View>
      </View>
      <Text accessibilityRole="header" style={text.title}>{"Tout le porc d'Abidjan, près de toi."}</Text>
      <Text style={text.body}>Restaurants, rôtisseries, lounges, boucheries et traiteurs : vois qui est ouvert, ce que ça coûte et ce que les autres en disent.</Text>
      <Dots index={0} />
      <Btn label="Suivant" block onPress={() => router.push('/onboarding/localisation')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  skip: { alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  skipText: { fontFamily: fonts.textBold, fontSize: 16, color: colors.orangeFonce },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 16 },
  blob: { width: 300, height: 300, maxWidth: '100%', borderTopLeftRadius: 132, borderTopRightRadius: 168, borderBottomRightRadius: 156, borderBottomLeftRadius: 144, backgroundColor: colors.peche, alignItems: 'center', justifyContent: 'center' },
});
