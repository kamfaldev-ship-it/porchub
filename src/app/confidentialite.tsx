import { CONFIDENTIALITE, LEGAL } from '@/data/legal';
import { TextPage } from '@/ui/TextPage';

export default function Confidentialite() {
  return <TextPage title="Confidentialité" sections={CONFIDENTIALITE} footer={`Contact : ${LEGAL.email}`} />;
}
