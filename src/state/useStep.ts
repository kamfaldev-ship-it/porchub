import { Href, router } from 'expo-router';
import { useState } from 'react';
import { SpotDraft, Step, stepError } from '@/data/vendor';
import { useVendor } from './vendor';

/** Saisie d'une étape : l'erreur disparaît dès qu'on corrige, et bloque le passage à la suite. */
export function useStep(draft: SpotDraft, step: Step, previous: Href) {
  const { change } = useVendor();
  const [error, setError] = useState<string | null>(null);
  return {
    error,
    setError,
    set: (patch: Partial<SpotDraft> | ((d: SpotDraft) => SpotDraft)) => {
      setError(null);
      change(typeof patch === 'function' ? patch : (d) => ({ ...d, ...patch }));
    },
    back: () => (router.canGoBack() ? router.back() : router.replace(previous)),
    next: (to: Href) => {
      const problem = stepError(draft, step);
      if (problem) return setError(problem);
      // `navigate` n'empile pas deux fois le même écran en cas de double toucher.
      router.navigate(to);
    },
  };
}
