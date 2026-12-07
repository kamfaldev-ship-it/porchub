import { LEGAL } from './legal';

/** Contact du support. `null` : pas de numéro (aucun numéro inventé). Format international, avec le 0 qui fait partie du numéro ivoirien. */
export const SUPPORT: { whatsapp: string | null; phone: string | null; email: string } = { whatsapp: '+2250767568549', phone: '+2250767568549', email: LEGAL.email };
