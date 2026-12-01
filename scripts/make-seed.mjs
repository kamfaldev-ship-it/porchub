/** Écrit le script SQL des spots d'essai à partir de src/data (une seule source). */
import { writeFileSync } from 'node:fs';
import { MENUS } from '../src/data/menus.ts';
import { SPOTS } from '../src/data/spots.ts';

export const SEED = new URL('../supabase/migrations/20261128000200_spots_essai.sql', import.meta.url);
const text = (v) => (v === null || v === undefined ? 'null' : `'${String(v).replaceAll("'", "''")}'`);
const json = (v) => (v === undefined ? 'null' : `${text(JSON.stringify(v))}::jsonb`);

export function seed() {
  const columns = ['id', 'name', 'type', 'commune', 'address', 'latitude', 'longitude', 'base_rating', 'base_reviews', 'price_min', 'price_max', 'dishes', 'menu', 'hours', 'delivery', 'takeaway', 'equipments', 'top_rated', 'phone', 'published', 'is_test'];
  const rows = SPOTS.map((s) => `  (${[
    text(s.id), text(s.name), text(s.type), text(s.commune), text(s.address), s.latitude, s.longitude, s.rating, s.reviews, s.priceMin, s.priceMax,
    json(s.dishes), json(MENUS[s.id]), json(s.hours), s.delivery, s.takeaway,
    s.equipments.length ? `array[${s.equipments.map(text).join(', ')}]` : "'{}'", s.topRated, 'null', true, true,
  ].join(', ')})`);
  return `-- GÉNÉRÉ par scripts/make-seed.mjs : ne pas modifier à la main.
-- Spots FICTIFS d'essai (is_test). Avant la publication : delete from public.spots where is_test;
-- Relancer ce script ne remplace pas un spot déjà présent.
insert into public.spots (${columns.join(', ')}) values
${rows.join(',\n')}
on conflict (id) do nothing;
`;
}

if (process.argv[1]?.endsWith('make-seed.mjs')) writeFileSync(SEED, seed());
