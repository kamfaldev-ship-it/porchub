import { useEffect, useState } from 'react';
import { isServerId } from '@/data/remote';
import { block, setMyReviews, syncLists } from '@/data/me';
import { server } from '@/data/server';
import { useMe } from './me';

const RETRY_MS = 20000;
const SEND_DELAY_MS = 600;

/** Charge les données du compte à la connexion, puis envoie les changements de favoris. */
export function AccountSync() {
  const { me, ready, apply } = useMe();
  const session = ready && server().online ? me.session : null;
  const [loadTry, setLoadTry] = useState(0);
  const [sendTry, setSendTry] = useState(0);

  useEffect(() => {
    if (!session) return;
    let alive = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const current = () => alive;
    (async () => {
      const [reviews, blocks, lists] = await Promise.all([server().myReviews(session), server().blocks(), server().library()]);
      if (!current()) return;
      if (reviews) apply((m) => (m.session === session ? setMyReviews(m, session, reviews) : m));
      if (blocks) {
        apply((m) => {
          if (m.session !== session) return m;
          // Les blocages faits avant la connexion, ou pas encore envoyés, sont conservés et envoyés.
          m.blocked.filter((b) => isServerId(b.id) && !blocks.some((x) => x.id === b.id)).forEach((b) => { void server().block(b); });
          return blocks.reduce(block, m);
        });
      }
      if (lists !== undefined) apply((m) => (m.session === session ? syncLists(m, lists) : m));
      if (!reviews || !blocks || lists === undefined) retry = setTimeout(() => setLoadTry((n) => n + 1), RETRY_MS);
    })();
    return () => {
      alive = false;
      clearTimeout(retry);
    };
  }, [session, apply, loadTry]);

  const pending = session && me.listsOwner === session && me.listsDirty ? me.lists : null;
  useEffect(() => {
    if (!pending) return;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const send = setTimeout(async () => {
      if (await server().saveLibrary(pending)) apply((m) => (m.lists === pending ? { ...m, listsDirty: false } : m));
      else retry = setTimeout(() => setSendTry((n) => n + 1), RETRY_MS);
    }, SEND_DELAY_MS);
    return () => {
      clearTimeout(send);
      clearTimeout(retry);
    };
  }, [pending, apply, sendTry]);

  return null;
}
