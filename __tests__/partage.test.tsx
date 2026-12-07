import { COMMUNE_CENTERS } from '@/data/spots';
import { shareMessage, SITE_URL } from '@/data/share';
import { SUPPORT } from '@/data/support';
import { COMMUNES } from '@/state/preferences';

test('le message de partage dit quoi, où, et donne le lien', () => {
  expect(shareMessage({ name: 'Chez Tantie Awa', type: 'four', commune: 'Cocody' })).toBe(`Chez Tantie Awa, restaurant à Cocody : à voir sur PorcHub.\n${SITE_URL}`);
  expect(shareMessage({ name: 'Grill Atchan', type: 'boucher', commune: '' })).toBe(`Grill Atchan, boucherie-charcuterie : à voir sur PorcHub.\n${SITE_URL}`);
});

test('le numéro de support est un numéro ivoirien complet, utilisable par wa.me', () => {
  expect(SUPPORT.whatsapp).toMatch(/^\+2250\d{9}$/);
});

test('les 13 communes d’Abidjan sont proposées, chacune avec un centre pour la carte', () => {
  expect(COMMUNES).toHaveLength(13);
  for (const c of ['Anyama', 'Bingerville', 'Songon', 'Cocody', 'Yopougon', 'Abobo']) expect(COMMUNES).toContain(c);
  for (const c of COMMUNES) {
    const centre = COMMUNE_CENTERS[c];
    expect(centre).toBeTruthy();
    // Dans le district d'Abidjan.
    expect(centre.latitude).toBeGreaterThan(5.2);
    expect(centre.latitude).toBeLessThan(5.6);
    expect(centre.longitude).toBeGreaterThan(-4.4);
    expect(centre.longitude).toBeLessThan(-3.8);
  }
});
