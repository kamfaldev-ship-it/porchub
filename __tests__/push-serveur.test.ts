import { BATCH, buildMessages, chunk, deadTokens, isExpoToken, sameSecret, type OutboxRow, type TokenRow } from '../supabase/functions/_shared/push';

const row = (id: number, user_id: string, title = 'Ta vidéo est publiée'): OutboxRow => ({ id, user_id, title, body: 'Prête.', data: { kind: 'video', id: 'v1' } });
const tok = (n: string, user_id: string): TokenRow => ({ token: `ExponentPushToken[${n}]`, user_id });

describe('notifications push : logique serveur', () => {
  it('reconnaît un vrai jeton Expo, refuse le reste', () => {
    expect(isExpoToken('ExponentPushToken[abc_DEF-123]')).toBe(true);
    expect(isExpoToken('ExpoPushToken[xyz]')).toBe(true);
    for (const bad of ['', 'abc', 'ExponentPushToken[]', 'ExponentPushToken[a b]', 'fcm:APA91b']) expect(isExpoToken(bad)).toBe(false);
  });

  it('un message par téléphone de la bonne personne, avec la cible à ouvrir', () => {
    const { messages, rowOf } = buildMessages([row(1, 'a'), row(2, 'b')], [tok('a1', 'a'), tok('a2', 'a'), tok('b1', 'b'), tok('c1', 'c')]);
    expect(messages.map((m) => m.to)).toEqual(['ExponentPushToken[a1]', 'ExponentPushToken[a2]', 'ExponentPushToken[b1]']);
    expect(rowOf).toEqual([1, 1, 2]);
    expect(messages[0]).toEqual({ to: 'ExponentPushToken[a1]', title: 'Ta vidéo est publiée', body: 'Prête.', data: { kind: 'video', id: 'v1' }, sound: 'default', channelId: 'porchub' });
  });

  it('un jeton mal formé ou sans propriétaire connu n’envoie rien', () => {
    expect(buildMessages([row(1, 'a')], [{ token: 'n’importe quoi', user_id: 'a' }, tok('z', 'zz')]).messages).toEqual([]);
  });

  it('découpe par paquets de 100, la limite d’Expo', () => {
    const parts = chunk(Array.from({ length: 250 }, (_, i) => i));
    expect(parts.map((p) => p.length)).toEqual([BATCH, BATCH, 50]);
    expect(chunk([])).toEqual([]);
  });

  it('oublie seulement les téléphones qu’Expo dit introuvables', () => {
    const { messages } = buildMessages([row(1, 'a')], [tok('a1', 'a'), tok('a2', 'a'), tok('a3', 'a')]);
    expect(deadTokens(messages, [{ status: 'ok' }, { status: 'error', details: { error: 'DeviceNotRegistered' } }, { status: 'error', details: { error: 'MessageRateExceeded' } }])).toEqual(['ExponentPushToken[a2]']);
  });

  it('compare le mot de passe d’appel sans accepter le vide ni une longueur différente', () => {
    expect(sameSecret('secret-1', 'secret-1')).toBe(true);
    expect(sameSecret('secret-1', 'secret-2')).toBe(false);
    expect(sameSecret('', '')).toBe(false);
    expect(sameSecret('a', 'ab')).toBe(false);
  });
});
