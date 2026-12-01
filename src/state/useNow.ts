import { useEffect, useState } from 'react';

/** L'heure avance : les statuts « ouvert / fermé » se mettent à jour chaque minute. */
export function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}
