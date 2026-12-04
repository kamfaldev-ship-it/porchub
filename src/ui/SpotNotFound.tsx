import { Text, View } from 'react-native';
import { goTo } from '@/nav';
import { Btn } from './Btn';
import { Mascot } from './Mascot';
import { Screen, text } from './Onboarding';

export function SpotNotFound() {
  return (
    <Screen>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
        <Mascot mood="triste" size={150} live />
        <Text accessibilityRole="header" style={[text.title, { textAlign: 'center' }]}>Spot introuvable</Text>
      </View>
      <Btn label="Retour à la carte" block onPress={() => goTo('/accueil')} />
    </Screen>
  );
}
