# Project notes

- Expo SDK 54. Read the docs of this version: https://docs.expo.dev/versions/v54.0.0/. Do not upgrade the SDK in passing.
- `npm test` (client logic, translations) and `npm run test:server` must pass. `npm run bundle` must build.
- `test/phone.mjs` is a phone in memory: the real `useLingua` against the real server. A change in sync, accounts,
  purchases or statistics needs a story in `test/app.test.mjs`. `test/sync.test.mjs` prints the seed of a failed run.
- All state lives in `src/useLingua.js`, screens only draw it. Modules without React Native in them
  are imported with the `.js` extension so that `node --test` can load them.
- Every interface string is in `src/locales/*.js`, in all four languages. The test fails on a missing or unused key.
- Free-tier limits are enforced by the server. If they change, change `src/limits.js` and `server/env.js` together.
- The privacy policy (`server/legal.js`), the consent text (`aiText`) and `app.json` → `privacyManifests` describe
  what the code really does. Change them together with the code.
