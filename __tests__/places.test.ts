import { parsePlaces, searchPlaces } from '@/lib/places';

const feature = (name: string, lon: number, lat: number, props: object = {}) => ({ geometry: { coordinates: [lon, lat] }, properties: { name, ...props } });

describe('recherche d’un repère', () => {
  it('garde les lieux d’Abidjan avec leur adresse, écarte les doublons, les lieux abîmés et ceux hors zone', () => {
    const places = parsePlaces({
      features: [
        feature('Mairie de Cocody', -3.99, 5.36, { street: 'Boulevard Latrille', district: 'Cocody', city: 'Abidjan' }),
        feature('Mairie de Cocody', -3.99, 5.36),
        feature('Mairie de Paris', 2.35, 48.85),
        { geometry: { coordinates: ['x', 1] }, properties: { name: 'Cassé' } },
        { properties: { name: 'Sans coordonnées' } },
        feature('', -4, 5.3),
        null,
      ],
    });
    expect(places).toHaveLength(1);
    expect(places[0]).toMatchObject({ name: 'Mairie de Cocody', detail: 'Boulevard Latrille, Cocody, Abidjan', position: { latitude: 5.36, longitude: -3.99 } });
    for (const bad of [null, {}, { features: 'x' }, []]) expect(parsePlaces(bad)).toEqual([]);
  });

  it('ne cherche pas en dessous de 3 lettres, interroge le service avec la zone d’Abidjan, et signale une panne par null', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true, json: async () => ({ features: [feature('Marché', -4, 5.3)] }) } as Response);
    expect(await searchPlaces('ma', { latitude: 5.36, longitude: -4 })).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
    const places = await searchPlaces('  marché ', { latitude: 5.36, longitude: -4 });
    expect(places?.[0].name).toBe('Marché');
    expect(String(fetchSpy.mock.calls[0][0])).toContain('q=march%C3%A9');
    expect(String(fetchSpy.mock.calls[0][0])).toContain('bbox=-4.25,5.15,-3.75,5.55');
    fetchSpy.mockResolvedValue({ ok: false } as Response);
    expect(await searchPlaces('marché', { latitude: 5.36, longitude: -4 })).toBeNull();
    fetchSpy.mockRejectedValue(new Error('réseau'));
    expect(await searchPlaces('marché', { latitude: 5.36, longitude: -4 })).toBeNull();
    fetchSpy.mockRestore();
  });
});
