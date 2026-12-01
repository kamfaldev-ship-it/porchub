import { Linking } from 'react-native';
import { track } from '@/data/events';
import type { Spot } from '@/data/spots';
import { useToast } from './Toast';

export const directionsUrl = (s: Spot) => `https://www.google.com/maps/dir/?api=1&destination=${s.latitude},${s.longitude}`;

/** Appel, WhatsApp et itinéraire, communs à la fiche rapide et à la fiche complète. */
export function useContact(spot: Spot) {
  const toast = useToast();
  const withPhone = (url: (phone: string) => string) => {
    if (!spot.phone) return toast.show(spot.isTest === false ? 'Ce spot n’a pas encore donné de numéro.' : 'Spot de test : aucun numéro pour le moment.');
    track(spot, 'call');
    Linking.openURL(url(spot.phone)).catch(() => toast.show('Impossible d’ouvrir cette application.'));
  };
  return {
    toast,
    call: () => withPhone((p) => `tel:${p}`),
    whatsapp: () => withPhone((p) => `https://wa.me/${p.replace(/\D/g, '')}`),
    directions: () => {
      track(spot, 'route');
      Linking.openURL(directionsUrl(spot)).catch(() => toast.show('Impossible d’ouvrir l’itinéraire.'));
    },
  };
}
