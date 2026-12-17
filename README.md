# PorcHub

Application mobile gratuite (iOS et Android, Expo SDK 58) pour trouver le porc à Abidjan dans les restaurants, rôtisseries & grills, lounges, boucheries-charcuteries et traiteurs. Elle a deux espaces : **client** et **vendeur**. L'**administration** se fait sur ordinateur, dans les pages `/admin` de la version web.

- Données, comptes et fonctions : **Supabase**. Le projet est relié par `.env.local`, qui contient l'adresse et la clé **publiable** uniquement.
- Admin en ligne : https://porchub-admin.kamfal.workers.dev
- Pages légales publiques : https://porchub-legal.kamfal.workers.dev
- Historique des décisions, des patterns et des erreurs corrigées : [JOURNAL.md](JOURNAL.md)

## Commandes

| Commande | Rôle |
|---|---|
| `npm install` | Installer les dépendances |
| `npx expo start` | Lancer l'app (Expo Go sur l'iPhone, même Wi-Fi que le Mac) |
| `npm run check` | Tout vérifier : types, lint, base, Jest, robot |
| `npm run db` | Tests de la base (toutes les migrations, exécutées deux fois, dans PGlite) |
| `npm test` | Tests Jest des écrans |
| `npm run e2e` | Robot (Chrome) sur la version web, avec un **faux serveur Supabase**. Variante `ROBOT=admin npm run e2e` : l'admin seulement |
| `npm run deploy:admin` | Publier l'admin (Worker de fichiers statiques `porchub-admin`) |
| `npm run deploy:legal` | Publier les pages légales (`porchub-legal`). `node scripts/deploy-legal.mjs --build` construit sans publier |
| `npx eas-cli@latest build --profile preview` | Build installable (profils dans `eas.json`) |

## Structure

```
src/app/          écrans (expo-router) : client, vendeur/, admin/, conditions, confidentialite
src/data/         logique et données : spots (SPOT_TYPES), logic (TYPE_LABELS), vendor, remote (Supabase), legal (textes légaux)
src/state/        états partagés (session, recherche, alertes, messages de l'équipe)
src/ui/           composants ; symbols.generated.ts (extrait des maquettes, ne pas modifier) ; accessories.ts (dessins des catégories)
src/admin/        composants de l'administration
supabase/functions/    fonctions serveur (Deno) : send-sms (hook Supabase : code de connexion des vendeurs sur WhatsApp par Infobip, SMS en secours) ; _shared = Infobip/Twilio/Orange/VerifyWay (code WhatsApp)
supabase/migrations/   scripts SQL, à exécuter dans l'ordre dans Supabase › SQL Editor (déjà exécutés : ne jamais les réécrire)
supabase/tests/        tests de la base
e2e/              robot et faux serveur Supabase
scripts/          deploy-admin, deploy-legal, extract-symbols, make-icons
store/            préparation des stores : réponses de confidentialité ; comptes-demo.md (privé, exclu de git)
```

## Règles du projet

- Les tests et le robot utilisent **le faux serveur**, jamais le vrai projet. Un essai sur le vrai projet se fait uniquement avec des comptes fictifs et l'accord explicite des propriétaires.
- Rester compatible **Expo Go (SDK 58)** tant que possible.
- Une modification de la base passe par une **nouvelle** migration, relançable sans risque.
- Ce qui est payant (abonnements, boost, paiement) est retiré de cette première version.
