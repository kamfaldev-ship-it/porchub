/** Exporte la version web du robot, reliée au faux serveur (jamais au vrai projet). */
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { FAKE_ENV } from './fake-supabase.mjs';

// `--clear` : sinon le cache pourrait garder les réglages d'un autre export.
// Toujours en version normale : en mode développement, Expo lit .env.local malgré les réglages passés ici.
const run = spawnSync('npx', ['expo', 'export', '-p', 'web', '--clear', '--output-dir', 'dist'], {
  stdio: 'inherit',
  env: { ...process.env, ...FAKE_ENV, EXPO_NO_DOTENV: '1', EXPO_PUBLIC_APERCU: '1' },
});
if (run.status !== 0) process.exit(run.status ?? 1);

// Garde-fou : aucun export de test ne doit contenir l'adresse d'un vrai projet.
for (const dir of ['dist']) {
  const js = `${dir}/_expo/static/js/web`;
  for (const file of readdirSync(js)) {
    const real = readFileSync(`${js}/${file}`, 'utf8').match(/https:\/\/[a-z0-9]{20}\.supabase\.co|sb_publishable_(?!robot)\w{10,}/);
    if (real) {
      console.error(`Arrêt : le vrai projet Supabase apparaît dans ${js}/${file}`);
      process.exit(1);
    }
  }
}
