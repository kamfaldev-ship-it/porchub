import { filterReviews, menuOf, ratingShares, reviewsOf } from '@/data/details';
import { createList, DEFAULT_LISTS, EMPTY_ME, FavList, mergeLists, Me, signIn, signOut, syncLists, toggleFavorite } from '@/data/me';
import { dataMessage, isServerId, parseSpot, supabaseRemote } from '@/data/remote';
import { SPOTS } from '@/data/spots';
import { parseCache } from '@/state/spots';

const A = '0700000001';
const B = '0500000002';
const ids = (lists: FavList[]) => lists.map((l) => `${l.id}:${l.spotIds.join('+')}`);
const server = (...spotIds: string[]): FavList[] => [{ ...DEFAULT_LISTS[0], spotIds }, DEFAULT_LISTS[1]];

describe('favoris entre téléphone et compte', () => {
  test('favoris faits sans compte : réunis à ceux du compte, rien de perdu', () => {
    const me = syncLists(signIn(toggleFavorite(EMPTY_ME, 'a-tester', 'local'), A), server('distant'));
    expect(ids(me.lists)).toEqual(['a-tester:distant+local', 'preferes:']);
    expect(me).toMatchObject({ listsOwner: A, listsDirty: true });
  });

  test('rien de nouveau sur le téléphone : on ne renvoie rien', () => {
    expect(syncLists(signIn(EMPTY_ME, A), server('distant'))).toMatchObject({ listsOwner: A, listsDirty: false });
    expect(syncLists(signIn(EMPTY_ME, A), null)).toMatchObject({ listsOwner: A, listsDirty: true });
  });

  test('déjà synchronisés : le serveur fait foi (un retrait fait ailleurs n’est pas annulé)', () => {
    const me: Me = { ...signIn(EMPTY_ME, A), lists: server('vieux'), listsOwner: A };
    expect(ids(syncLists(me, server()).lists)).toEqual(['a-tester:', 'preferes:']);
  });

  test('changements pas encore envoyés : ils ne sont pas écrasés', () => {
    const me = toggleFavorite({ ...signIn(EMPTY_ME, A), listsOwner: A }, 'a-tester', 'nouveau');
    expect(syncLists(me, server('distant'))).toBe(me);
  });

  test('un autre compte ne récupère jamais les favoris du précédent', () => {
    const left = toggleFavorite({ ...signIn(EMPTY_ME, A), listsOwner: A }, 'a-tester', 'secret-de-A');
    const other = syncLists(signIn(signOut(left), B), null);
    expect(ids(other.lists)).toEqual(['a-tester:', 'preferes:']);
    expect(other).toMatchObject({ listsOwner: B, listsDirty: false });
  });

  test('déconnexion : les favoris et blocages envoyés quittent le téléphone', () => {
    const synced: Me = { ...signIn(EMPTY_ME, A), lists: server('x'), listsOwner: A, blocked: [{ id: 'u', name: 'U' }] };
    expect(signOut(synced)).toMatchObject({ session: null, lists: DEFAULT_LISTS, listsOwner: null, blocked: [] });
    expect(signOut({ ...synced, listsDirty: true }).lists).toBe(synced.lists);
    // En mode test, rien n'est en ligne : les favoris restent.
    const local = toggleFavorite(signIn(EMPTY_ME, A), 'a-tester', 'x');
    expect(signOut(local).lists).toBe(local.lists);
  });

  test('deux listes de même nom n’en font qu’une', () => {
    const a = createList(EMPTY_ME, 'liste-1', 'Samedi', ['x']).lists;
    const b = createList(EMPTY_ME, 'liste-2', 'samedi', ['y']).lists.slice(2);
    expect(ids(mergeLists(a, b))).toEqual(['a-tester:', 'preferes:', 'liste-1:x+y']);
    expect(ids(a)).toEqual(['a-tester:', 'preferes:', 'liste-1:x']);
  });
});

const row = {
  id: 'vrai', name: 'Vrai Spot', type: 'lounge', commune: 'Cocody', address: 'Rue', latitude: 5.3, longitude: -4, rating: '0', reviews: 0,
  price_min: 1000, price_max: 2000, dishes: [{ name: 'Porc braisé', price: 1000 }], menu: null, hours: Array(7).fill({ open: 10, close: 22 }),
  delivery: true, takeaway: false, equipments: [], top_rated: false, phone: '  ', is_test: false,
};

test('spot venu du serveur : lu correctement, sans numéro vide ni avis d’exemple', () => {
  const spot = parseSpot({ ...row, id: 'tantie-awa' })!;
  expect(spot).toMatchObject({ rating: 0, reviews: 0, phone: null, isTest: false, menu: undefined });
  expect(reviewsOf(spot)).toEqual([]);
  expect(ratingShares(spot)).toEqual([0, 0, 0, 0, 0]);
  expect(menuOf({ ...spot, id: 'vrai' })).toEqual(row.dishes);
});

test('spot mal saisi : ignoré au lieu de faire planter l’application', () => {
  for (const bad of [null, {}, { ...row, hours: [] }, { ...row, hours: Array(7).fill({}) }, { ...row, type: 'bar' }, { ...row, latitude: null }, { ...row, dishes: 'porc' }, { ...row, price_min: '1' }, { ...row, name: '' }])
    expect(parseSpot(bad)).toBeNull();
});

test('cache des spots abîmé : ignoré', () => {
  for (const raw of [null, 'x', '[]', '{}', '[{"id":"a"}]']) expect(parseCache(raw)).toBeNull();
  expect(parseCache(JSON.stringify(SPOTS))).toHaveLength(SPOTS.length);
});

test('les vrais avis passent avant les exemples', () => {
  const real = { id: 'r', authorId: 'u', author: 'Zed', commune: 'Cocody', daysAgo: 30, stars: 4 as const, text: '', useful: 0 };
  expect(filterReviews([...reviewsOf(SPOTS[0]), real], 'Tous').map((r) => r.id)).toEqual(['r', 'aya', 'yao', 'moussa']);
});

test('messages et identifiants', () => {
  expect(dataMessage({ code: 'PGRST205' })).toMatch(/pas encore activée/);
  expect(dataMessage({ message: 'Trop de signalements' })).toMatch(/Trop de signalements/);
  expect(dataMessage({ message: 'TypeError: Failed to fetch' })).toMatch(/connexion/);
  expect(isServerId('00000000-0000-0000-0000-00000000000a')).toBe(true);
  expect(isServerId('demo:aya')).toBe(false);
});

describe('échanges avec le serveur', () => {
  const session = { getSession: async () => ({ data: { session: { user: { id: 'moi' } } } }) };
  const draft = { spotId: 'tantie-awa', stars: 4, text: ' bon ', criteria: { Goût: 5, Portion: 4, Accueil: 3, Prix: 2 } };
  const table = (updated: unknown[], insert: jest.Mock) => ({
    update: () => ({ eq: () => ({ eq: () => ({ select: async () => ({ data: updated, error: null }) }) }) }),
    insert,
  });

  test('avis : publié s’il n’existe pas, sinon seulement modifié', async () => {
    const insert = jest.fn(async () => ({ error: null }));
    const create = supabaseRemote({ auth: session, from: () => table([], insert) } as never);
    expect(await create.saveReview(draft, 'Cocody')).toEqual({ ok: true });
    expect(insert).toHaveBeenCalledWith({ spot_id: 'tantie-awa', stars: 4, taste: 5, portion: 4, welcome: 3, price: 2, body: 'bon', commune: 'Cocody' });
    insert.mockClear();
    const edit = supabaseRemote({ auth: session, from: () => table([{ id: '1' }], insert) } as never);
    expect(await edit.saveReview(draft, 'Cocody')).toEqual({ ok: true });
    expect(insert).not.toHaveBeenCalled();
  });

  test('un avis d’exemple signalé part sans faux identifiant', async () => {
    const insert = jest.fn(async () => ({ error: null }));
    const remote = supabaseRemote({ from: () => ({ insert }) } as never);
    await remote.report('tantie-awa', 'Faux avis', 'moussa');
    expect(insert).toHaveBeenCalledWith({ spot_id: 'tantie-awa', reason: 'Faux avis', review_id: null });
  });

  test('serveur injoignable : jamais d’exception', async () => {
    const boom = () => { throw new TypeError('fetch failed'); };
    const remote = supabaseRemote({ rpc: boom, from: boom, auth: { getSession: boom } } as never);
    expect(await remote.spots()).toBeUndefined();
    expect(await remote.spotReviews('x', 0)).toBeUndefined();
    expect(await remote.myReviews(A)).toBeUndefined();
    expect(await remote.library()).toBeUndefined();
    expect(await remote.saveLibrary([])).toBe(false);
    expect(await remote.block({ id: 'u', name: 'U' })).toBe(false);
    expect((await remote.saveReview(draft, '')).ok).toBe(false);
    expect((await remote.deleteReview('x')).ok).toBe(false);
    expect((await remote.report('x', 'Faux avis')).ok).toBe(false);
  });
});
