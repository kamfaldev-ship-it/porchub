This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## PorcHub project conventions

See `README.md` for commands and `JOURNAL.md` for the dated log of decisions, patterns and fixed errors. **Add a JOURNAL.md entry at the end of each working session.** Never put passwords or personal phone numbers in these files.

- **React Compiler lint is strict** (`npm run lint -- --max-warnings=0`). No `setState` inside effects, no ref reads during render, no `Date.now()` during render. Prefer a `key` remount over resetting state in an effect, derived state over copied state, and `useState(() => Date.now())` for a stable "now".
- **Single sources.**
  - Spot categories: `SPOT_TYPES` / `isSpotType` in `src/data/spots.ts`, labels in `TYPE_LABELS`, map accessories in `src/ui/accessories.ts`.
  - Legal texts: `src/data/legal.ts`, used by the app and by `scripts/deploy-legal.mjs`.
  - `src/ui/symbols.generated.ts` is generated from the mockups: never edit it by hand.
- **Motion.** All animation goes through `src/ui/motion.tsx` (`Press`, `Appear`, `Pop`, `Float`, `haptic`, `DUR`), using React Native `Animated` (no Reanimated). Respect `useReducedMotion`. In Jest, faded-in elements are checked with `toBeOnTheScreen`, and sheets closed by hand with `waitFor`.
- **SQL migrations** in `supabase/migrations/` have already been run on the real project, so never change what they do.
  - Add a new dated file instead, and make it re-runnable (the tests run every migration twice).
  - If real user data needs a choice, stop with a clear message and take the choice as a parameter. Never pick a default for the user.
  - To change one line of a function, use `pg_get_functiondef` + `replace` + `execute`, and fail if the expected text is missing.
  - Beware: `on conflict do nothing` does **not** skip CHECK constraints.
- **Tests never touch the real Supabase project.** Jest uses local data, `npm run db` uses PGlite, `npm run e2e` uses `e2e/fake-supabase.mjs` + `e2e/fake-admin.mjs`. Never use a `--dev` export for the robot.
- **Deploys** are static-asset Cloudflare Workers (`wrangler.admin.jsonc`, `wrangler.legal.jsonc`). The admin deploy script refuses any secret key or the robot's fake server address in the bundle.
- **Compte obligatoire** (décision du 5 décembre 2026) : sans session, `src/auth/LoginGate.tsx` renvoie tout vers `/connexion` (pages ouvertes : `/`, `/connexion`, `/recuperation`, `/conditions`, `/confidentialite` ; `/vendeur*` et `/admin*` ont leur propre connexion). Après la connexion, retour à la page demandée (`?suite=`), sauf l'accueil (la présentation passe avant la première fois).
- **Connexion par numéro, sans code envoyé** (fonction Edge `compte`, logique pure et testée dans `supabase/functions/compte/logique.ts`, entrée Deno `index.ts`, déployée avec `--no-verify-jwt`, secret `COMPTE_POIVRE` ≥ 32 caractères). Comptes Supabase « téléphone + mot de passe », mais personne ne tape de mot de passe :
  - client : prénom + numéro saisi deux fois. Mot de passe = secret aléatoire du téléphone (`src/auth/secret.ts`, AsyncStorage `porchub.secret-telephone`, `expo-crypto`). Même téléphone → reconnecté ; autre téléphone → refusé (`autre-telephone`) → code de récupération ;
  - vendeur et équipe : numéro + **code à 4 chiffres** (refus de 0000, 1234, 9876…). Le code n'est **jamais** le mot de passe : la fonction le vérifie (PBKDF2 100 000 tours, sel + poivre, table `codes_pin`), bloque 15 min après 5 erreurs et définitivement après 10, puis remplace le mot de passe Supabase par un mot aléatoire rendu à l'app ;
  - récupération : l'équipe donne un code à 6 chiffres (admin › utilisateur › « Donner un code de récupération », ou `supabase/code-recuperation.sql`), 24 h, 5 essais, usage unique ; seul un admin peut en donner un pour un membre de l'équipe.
  - Tables `codes_pin`, `connexion_essais`, `codes_recuperation` : lisibles par personne (rôle service seulement). Robot : faux serveur `e2e/fake-supabase.mjs` (`/functions/v1/compte`, `grant_type=password`), code de récupération toujours `482913`, codes des comptes admin `2580`.
  - **Code WhatsApp (VerifyWay), décision du 17 décembre 2026** — prouve le numéro à la création d'un compte (client et vendeur) et à la récupération sur un nouveau téléphone. Le code à 6 chiffres est créé et vérifié par la fonction `compte` (actions `otp_statut`, `otp_envoyer`, et champ `otp` de `client_creer`, `vendeur_creer`, `recuperer`) ; VerifyWay (`_shared/verifyway.ts`, secret `VERIFYWAY_API_KEY`) ne fait que le livrer. Table `codes_otp` (empreinte SHA-256 + poivre, 10 min, 5 essais, 1 envoi par 60 s, 5 par heure ; la ligne n'est **jamais effacée après 5 erreurs**, sinon les compteurs d'envoi repartent à zéro). Interrupteur `server_flags.otp_inscription`, **éteint par défaut** : tant qu'il l'est, rien ne change (`otp_envoyer` répond `envoye: false` et l'app crée le compte sans code). L'app ne décide jamais seule : elle appelle `client`/`vendeurCreer` sans code, et si le serveur répond `OTP_REQUIS` elle demande le code (`demanderCode`) puis rappelle avec `otp`. Le texte du message WhatsApp est le modèle de VerifyWay (non modifiable). Mode test de l'app : jamais de code ; robot : `FAKE_OTP=1` allume le code (bon code `654321`). Un compte dont le numéro est prouvé a `profiles.phone_verified = true` et `verified_phone`.
  - `profiles.phone_verified` / `mark_phone_verified()` et l'interrupteur `server_flags.verif_numero` (envoi du spot) restent : `phone_verified` est maintenant posé par la fonction `compte` après le code WhatsApp. L'interrupteur `verif_numero` ne s'allume qu'une fois `otp_inscription` en service. La fonction `send-sms` reste débranchée.

## Plusieurs spots par compte vendeur (depuis le 17 décembre 2026)
- Un restaurateur gère jusqu'à **5 spots** (`MAX_SPOTS`, même limite dans `submit_spot`) depuis le même compte. L'index `spots_un_par_compte` a disparu.
- Le serveur retient le **spot actif** (`profiles.active_spot`, jamais modifiable par le client) ; `public.current_spot_id()` le donne, ou à défaut le plus ancien spot du compte. Toutes les fonctions du vendeur (`my_spot`, `vendor_space`, `vendor_spot_id`, `vendor_add_video`, `vendor_videos`, offres, horaires, réponses…) travaillent sur lui : **ne jamais écrire `where owner_id = auth.uid()` pour trouver « le » spot du vendeur**, passer par `current_spot_id()` (un sous-select scalaire sur `owner_id` casse dès le deuxième spot).
- `my_spots()` liste les spots, `vendor_switch_spot(id)` change le spot actif, `submit_spot` avec `new: true` en ajoute un (sans `new`, il corrige le spot actif tant qu'il n'est pas en ligne). Côté app : `useMySpots`, écran `vendeur/spots.tsx`, brouillon `adding` dans `state/vendor.tsx` (`begin(draft, adding)` ; « Modifier » repasse toujours `adding` à faux).
- `submit_spot` est corrigée **sur place** par plusieurs migrations (`pg_get_functiondef` + `replace`) : ne pas la recréer en entier, patcher la définition en vigueur comme le fait `20261217000200_plusieurs_spots.sql`.
- Les vidéos et notifications push suivent le spot de la ligne (`spot_id`, `owner_id`), pas le spot actif ; seule la liste des vidéos de la gestion est celle du spot actif.

## Menu complet : plats, accompagnements, boissons, desserts (depuis le 18 décembre 2026)
- Le menu reste le JSON `spots.menu`. Chaque ligne : `{ name, price }` plus, au besoin, `kind` (`accompagnement`, `boisson`, `dessert` ; **absent = plat**, donc les anciens menus ne changent pas) et `note` (80 caractères : « servi avec alloco ou frites », « 33 cl »). Jusqu'à 60 lignes.
- Un plat sans précision reste exactement `{ name, price }` (l'application n'écrit jamais `kind: 'plat'`, le serveur non plus). Les rubriques, textes et idées de saisie (Coca-Cola, Vody, Beaufort, Desperados, alloco…) sont dans `MENU_SECTIONS` (`src/data/details.ts`) ; `parseMenuItems` relit tout menu venu du serveur.
- **Dès l'inscription (19 décembre 2026)** : étape « Ton menu » en deux écrans, `vendeur/menu` (plat principal + prix, **obligatoire**, = `dish_name`/`dish_price`) puis `vendeur/menu-suite` (autres plats, accompagnements, boissons, desserts, facultatif, bouton « Passer »). `submit_spot` accepte `menu` (liste complète, plat principal en premier, nettoyée par `menu_propre`) ; **sans `menu`, le menu en place ne change pas**. `my_spot_menu()` relit le menu pour qu'une correction avant la mise en ligne le garde ; brouillon `menu: null` = menu inconnu, rien n'est envoyé.
- Seuls les **plats** alimentent `spots.dishes` (fiche rapide) et peuvent porter l'étoile ; `vendor_save_menu` retombe sur le premier plat si l'étoile vise autre chose (anciennes versions de l'app).
- Pas de photos de plats ni de boissons pour l'instant : des images publiques sans modération seraient un risque, à décider avec le propriétaire (stockage, vérification par l'équipe comme les vidéos).

## Vidéos : Cloudflare R2 (depuis le 7 décembre 2026)
- Les fichiers vidéo sont dans le bucket R2 privé `porchub-videos`, servi par le Worker `porchub-videos` (`workers/videos/index.js`, config `wrangler.videos.jsonc`, `npm run deploy:videos`). Adresse : `EXPO_PUBLIC_VIDEOS_URL` (publique).
- L'app et l'admin passent par `src/lib/videoStore.ts` : avec l'adresse, c'est le Worker ; sans, le stockage Supabase des essais (tests Jest et robot).
- Le Worker reconnaît la personne avec sa session Supabase (jamais de clé secrète dans l'app), applique les règles de la base (`can_upload_video`, `video_is_public`, `video_equipe`), et signe les adresses de lecture (HMAC, 2 h, secret `VIDEO_SIGNING_KEY` dans Cloudflare, copie `~/.config/porchub/video-signing.key`).
- Base : interrupteur `server_flags.videos_r2` (allumé sur le vrai projet), colonnes `spot_videos.r2` et `size`. Une vidéo `r2 = false` dépend encore de `storage.objects`.
- Piège : un Worker redéployé garde son secret ; `wrangler secret put` seulement si on le change (toutes les adresses signées en cours deviennent invalides).

## Mises à jour sans Apple (EAS Update) et soumission iOS
- Projet EAS `@kamfal/porchub` (`app.json` : `owner`, `extra.eas.projectId`, `updates.url`, `runtimeVersion.policy = appVersion`). Canaux dans `eas.json`.
- `npx eas-cli update --channel production --message "…"` ne livre que du JavaScript. Un changement natif (bibliothèque, permission, plugin) = nouveau build **et** nouvelle `version` dans `app.json` (sinon l'ancien build recevrait du JavaScript incompatible).
- Après toute commande `eas` qui modifie `app.json`, relire le diff : `update:configure` y a déjà dupliqué les permissions Android.
- Comptes de démo des stores : `store/comptes-demo.md` (privé). Ne jamais mettre de code ou de numéro réel dans `JOURNAL.md`, `README.md` ni ce fichier.
