import { LEGAL } from './legal';

/** Contact du support : à remplir avant le lancement. `null` : pas encore de numéro (aucun numéro inventé). */
export const SUPPORT: { whatsapp: string | null; phone: string | null; email: string } = { whatsapp: null, phone: null, email: LEGAL.email };
