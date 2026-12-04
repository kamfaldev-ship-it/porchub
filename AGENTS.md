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
