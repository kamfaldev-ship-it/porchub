/** Écrans qui portent sur un avis reçu (19 et 20). */
import { Redirect, useLocalSearchParams } from 'expo-router';
import { ReactNode } from 'react';
import type { VendorReview, VendorSpace } from '@/data/space';
import { SpaceGate } from './VendorPage';

export function ReviewTarget({ children }: { children: (space: VendorSpace, review: VendorReview) => ReactNode }) {
  const { avis } = useLocalSearchParams<{ avis?: string }>();
  return (
    <SpaceGate>
      {(space) => {
        const review = space.reviews.find((r) => r.id === avis);
        // L'avis a pu être supprimé par son auteur ou masqué.
        return review ? <>{children(space, review)}</> : <Redirect href="/vendeur/gestion/avis" />;
      }}
    </SpaceGate>
  );
}
