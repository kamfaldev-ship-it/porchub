import { block, createList, deleteAccount, deleteList, deleteReview, EMPTY_ME, favoriteCount, formatPhone, initials, isFavorite, isValidPhone, listNameError, markSeen, Me, myName, myReviewOf, myReviews, parseMe, phoneDigits, rename, saveReview, signIn, signOut, toggleFavorite } from '@/data/me';
import { errorCode } from '@/states/ErrorScreen';
import { isOffline } from '@/states/useOffline';

const A = '0700000001';
const B = '0500000002';
const draft = (spotId: string, stars: number, text = '') => ({ spotId, stars, text, criteria: { Goût: 0, Portion: 0, Accueil: 0, Prix: 0 } });

test('numéro : 10 chiffres commençant par 0', () => {
  expect(phoneDigits('07 00-00.00 01 999')).toBe(A);
  expect([A, '1700000001', '070000000', ''].map(isValidPhone)).toEqual([true, false, false, false]);
  expect(formatPhone(A)).toBe('07 00 00 00 01');
  expect(signIn(EMPTY_ME, '123')).toBe(EMPTY_ME);
});

test('données abîmées : on repart proprement sans planter', () => {
  for (const raw of [null, '', 'xx', '42', 'null', '[]']) expect(parseMe(raw).lists.map((l) => l.id)).toEqual(['a-tester', 'preferes']);
  const me = parseMe(JSON.stringify({ session: 'abc', lists: [null, { id: 3 }, { id: 'x', name: 'X', spotIds: [1, 'a', 'a'] }], reviews: [null, { spotId: 'a', owner: A, stars: 9 }, { spotId: 'a', owner: A, stars: 4 }], seen: 'non', blocked: [2] }));
  expect(me.session).toBeNull();
  expect(me.lists.map((l) => l.id)).toEqual(['a-tester', 'preferes', 'x']);
  expect(me.lists[2].spotIds).toEqual(['a']);
  expect(me.reviews).toHaveLength(1);
  expect(me.reviews[0]).toMatchObject({ stars: 4, text: '', criteria: { Goût: 0, Prix: 0 } });
  expect([me.seen, me.blocked]).toEqual([[], []]);
});

test('données enregistrées puis relues à l’identique', () => {
  let me = signIn(EMPTY_ME, A);
  me = saveReview(rename(me, ' Aya '), draft('s1', 4, ' bon '), 10);
  me = createList(toggleFavorite(me, 'preferes', 's1'), 'liste-1', 'Samedi', ['s2']);
  expect(parseMe(JSON.stringify(me))).toEqual(me);
  expect(myName(me)).toBe('Aya');
});

test('favoris : bascule, compte sans doublon, listes', () => {
  let me = toggleFavorite(toggleFavorite(EMPTY_ME, 'a-tester', 's1'), 'preferes', 's1');
  expect(favoriteCount(me)).toBe(1);
  me = toggleFavorite(toggleFavorite(me, 'a-tester', 's1'), 'preferes', 's1');
  expect(isFavorite(me, 's1')).toBe(false);
  expect(listNameError(me, '  ')).toBeTruthy();
  expect(listNameError(me, 'a TESTER')).toBeTruthy();
  expect(createList(me, 'x', 'À tester')).toBe(me);
  const more = createList(me, 'x', 'Samedi');
  expect(deleteList(more, 'x').lists).toHaveLength(2);
  expect(deleteList(more, 'a-tester')).toBe(more);
});

test('avis : un par spot, réservé aux personnes connectées, séparés par compte', () => {
  expect(saveReview(EMPTY_ME, draft('s1', 5), 1)).toBe(EMPTY_ME);
  let me: Me = signIn(EMPTY_ME, A);
  expect(saveReview(me, draft('s1', 0), 1)).toBe(me);
  me = saveReview(saveReview(me, draft('s1', 2, 'a'), 1), draft('s1', 5, 'x'.repeat(600)), 2);
  expect(myReviews(me)).toHaveLength(1);
  expect(myReviewOf(me, 's1')!.stars).toBe(5);
  expect(myReviewOf(me, 's1')!.text).toHaveLength(500);
  const other = signIn(signOut(me), B);
  expect(myReviews(other)).toHaveLength(0);
  expect(myReviews(deleteReview(other, 's1'))).toHaveLength(0);
  expect(myReviews(signIn(deleteReview(other, 's1'), A))).toHaveLength(1);
});

test('suppression du compte : ses données disparaissent, pas celles d’un autre', () => {
  let me = saveReview(signIn(EMPTY_ME, B), draft('s2', 3), 1);
  me = saveReview(rename(signIn(me, A), 'Aya'), draft('s1', 5), 2);
  me = markSeen(block(toggleFavorite(me, 'preferes', 's1'), { id: 'demo:moussa', name: 'Moussa T.' }), 's1');
  const gone = deleteAccount(me);
  expect(gone).toMatchObject({ session: null, blocked: [], seen: [] });
  expect(favoriteCount(gone)).toBe(0);
  expect(gone.names[A]).toBeUndefined();
  expect(gone.reviews.map((r) => r.owner)).toEqual([B]);
});

test('derniers spots vus : 5 au plus, le plus récent d’abord', () => {
  const me = ['a', 'b', 'c', 'd', 'e', 'f', 'b'].reduce(markSeen, EMPTY_ME);
  expect(me.seen).toEqual(['b', 'f', 'e', 'd', 'c']);
  expect(markSeen(me, 'b')).toBe(me);
});

test('petits outils : initiales, réseau, code d’erreur', () => {
  expect(initials('aya koné bamba')).toBe('AK');
  expect(initials('  ')).toBe('');
  expect(isOffline({})).toBe(false);
  expect(isOffline({ isConnected: true, isInternetReachable: false })).toBe(true);
  expect(errorCode('boum')).toBe(errorCode('boum'));
  expect(errorCode('')).toMatch(/^E-[0-9A-Z]{6}$/);
});
