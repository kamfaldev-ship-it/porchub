import { useEffect, useState } from 'react';
import { Review, reviewsOf } from '@/data/details';
import { isBlocked } from '@/data/me';
import { server } from '@/data/server';
import type { Spot } from '@/data/spots';
import { useMe } from './me';

/** Avis des autres sur un spot : ceux du serveur, plus les exemples des spots d'essai. */
export function useSpotReviews(spot: Spot) {
  const { me } = useMe();
  // `null` : en cours ; `undefined` : le serveur n'a pas répondu.
  const [remote, setRemote] = useState<Review[] | null | undefined>(null);
  const blockedCount = me.blocked.length;
  const [mineReply, setMineReply] = useState<string | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    void Promise.all([server().spotReviews(spot.id, Date.now()), server().replies(spot.id)]).then(([list, replies]) => {
      if (!alive) return;
      setRemote(list?.map((r) => ({ ...r, reply: replies.find((a) => a.reviewId === r.id)?.reply ?? r.reply })));
      setMineReply(replies.find((a) => a.mine)?.reply);
    });
    return () => {
      alive = false;
    };
  }, [spot.id, me.session, blockedCount]);

  const reviews = [...(remote ?? []), ...reviewsOf(spot)].filter((r) => !isBlocked(me, r.authorId));
  return { reviews, mineReply, loading: remote === null, failed: remote === undefined };
}
