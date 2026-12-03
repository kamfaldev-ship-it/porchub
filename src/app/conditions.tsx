import { router } from 'expo-router';
import { CONDITIONS, LEGAL } from '@/data/legal';
import { Btn } from '@/ui/Btn';
import { TextPage } from '@/ui/TextPage';

export default function Conditions() {
  return (
    <TextPage title="Conditions d’utilisation" sections={CONDITIONS} footer={`Mise à jour : ${LEGAL.updated}`}>
      <Btn label="Politique de confidentialité" icon="lock" kind="outline" block onPress={() => router.push('/confidentialite')} />
    </TextPage>
  );
}
