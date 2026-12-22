# LinguaLens

An iPhone app: point the camera at an object and get its name in the language you are learning, with transcription, translation, an example and pronunciation. Words go into a dictionary, and from there into spaced-repetition flashcards and a quiz.

**App → our server → AI.** Keys live only on the server. The app works without an account; an account adds a backup of the words.

| Document | About |
|---|---|
| [KPI.md](KPI.md) | goals, how they are measured, the plan (in Ukrainian) |
| [DEPLOY.md](DEPLOY.md) | the server on Google Cloud Run |
| [APPSTORE.md](APPSTORE.md) | subscriptions, build, App Store answers |
| [TESTING.md](TESTING.md) | running locally, the checklist for a real iPhone |
| [MONETIZATION.md](MONETIZATION.md) | prices, limits, the paywall |
| [SECURITY.md](SECURITY.md) | what is protected and how |

## Run it locally

The server (Node 22 or newer, no dependencies to install):

```powershell
cd server
copy .env.example .env
```

Put a `GEMINI_API_KEY` from [aistudio.google.com/apikey](https://aistudio.google.com/apikey) into `.env`, then:

```powershell
npm start
```

The app, in a second window. The phone and the computer must be on the same Wi-Fi:

```powershell
npm install
```

```powershell
npx expo start
```

Scan the QR code with the iPhone camera. The app finds the server by itself: it takes the address Expo already knows. For another address set `EXPO_PUBLIC_API_URL` in `.env.local`.

In Expo Go everything works except purchases: StoreKit needs a real build.

## Checks

```powershell
npm test
```

```powershell
npm run test:server
```

```powershell
npm run bundle
```

GitHub Actions runs the same three on every push.

## How it is built

```
App.js                    tabs and the order of windows on top of each other
src/useLingua.js          all state and all actions
src/*Screen.js, *Sheet.js what is drawn

  logic without React Native, covered by tests
src/srs.js  quiz.js  merge.js  crop.js  limits.js  plans.js  dates.js  langs.js  achievements.js

  the outside world
src/api.js  auth.js  storage.js  secure.js  photos.js  purchases.js  wordOfDay.js  track.js  speech.js

  appearance
src/theme.js  motion.js  ui.js  Chrome.js  Sticker.js  Mascot.js  icons.js

server/server.js          routes
server/ai.js              prompts and parsing of the answer
server/quota.js           free scans, the daily ceiling of the AI bill
server/apple.js  subs.js  signature check of purchases, subscription state
server/auth.js  mail.js   accounts, password reset
server/sync.js  store.js  words of the account, Firestore or a local file
server/kpi.js             product metrics
server/legal.js           /privacy /terms /support
```

**Scan.** The photo is reduced to 1024 px and sent. The answer holds the word and the outline of the object. The sticker is cut from the original photo on the phone. Neither photo is kept after that.

**Sync.** The phone sends only changed words and gets only what changed since the last time. The later edit wins. A deleted word leaves a mark, otherwise it would come back from another device.

**Word of the day.** Everyone has their own order of 320 words without repeats. The app takes 14 days ahead and schedules local notifications, so they work offline.

**Subscription.** Apple signs every purchase, the server checks the signature. The app itself never decides that Pro is paid.

## Design

[Figma](https://www.figma.com/design/c5DX8UXHJUdO58fwjIRTFq), the values are compared in `figma/STATE.md`.

Warm chalk `#FAF8F4` and one accent `#5B4FD6`, taken from the skin of Lingo. Turquoise means success, amber the streak, red an error. Animation curves and durations are in `src/motion.js`: leaving is always faster than appearing, only the flashcard overshoots, and the system "Reduce Motion" setting is respected. Letter spacing and line height depend on the size: `type(size, family)` in `src/theme.js`.

`npm run icons` redraws the app icon and the splash screen from vectors. It needs Playwright, which is not among the dependencies: `npm install --no-save playwright`, then `npx playwright install chromium`.
