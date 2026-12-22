# Testing

## On the computer

`npm test`, `npm run test:server` and `npm run bundle`. They cover the logic: reviews, streaks, sync, limits, translations, purchase signatures, quotas. `test/app.test.mjs` runs whole stories with two phones against the real server: a deleted account, two people on one phone, a purchase without a connection. They do not replace a real iPhone.

## Expo Go

Start as in the [README](README.md). If the phone does not connect:

| Symptom | What to do |
|---|---|
| Expo gives the address of a VPN adapter | turn the VPN off, or `npx expo start --tunnel` together with `EXPO_PUBLIC_API_URL` in `.env.local` |
| A scan says "No connection" | the server is not running, or Windows Firewall blocks port 3000. In development builds Settings has a "Check connection" button |
| `running scripts is disabled` in PowerShell | write `npm.cmd` instead of `npm`, or once `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |

## A real iPhone, before every release

Install from TestFlight. Tick everything, ideally on a small iPhone (SE) and a large one.

**First launch**
- [ ] The interface is in the language of the phone
- [ ] After "Continue" the system asks about notifications, then the camera
- [ ] The first shutter press asks for consent. "Not now" sends nothing
- [ ] Settings → Data → "Stop sending photos to AI": the next shutter press asks again

**Scan**
- [ ] A cup, a chair, a phone: the right word in about 2 seconds, the sticker follows the outline of the object
- [ ] A blank wall: "Can't make out the object", the number of scans does not change
- [ ] Airplane mode: a clear message, everything else works
- [ ] Switching the tab while it is recognizing: the result is still there
- [ ] Pronunciation is heard with the silent switch on

**Words and learning**
- [ ] Deleted words do not come back after a restart
- [ ] Stickers are still there after installing the next build over this one
- [ ] The quiz opens from 4 different words. Closing it halfway counts nothing

**Account**
- [ ] Sign up, sign in on a second device: the words arrive. Delete one there: it disappears here
- [ ] A password reset email arrives and is not in spam
- [ ] Delete the account: signing in is no longer possible, the words on the phone remain
- [ ] Sign out, "Erase all words", sign in: the words are back
- [ ] A guest's words are there after restoring an iCloud backup on another iPhone

**Pro** (TestFlight or a sandbox account)
- [ ] The paywall shows four prices in the currency of the store, the year has a free trial
- [ ] Buy, close the app, open it: Pro is active. Settings opens the Apple subscription screen
- [ ] Delete the app, install it again, "Restore purchases": Pro is back
- [ ] Cancel and wait until the sandbox period ends: Pro turns off by itself
- [ ] Closing the Apple window without buying shows no error
- [ ] Airplane mode right after paying: a message that Pro will turn on later. Connection back: it does within a minute
- [ ] "Restore purchases", close the Apple ID window: no message that the App Store is unavailable

**Daily word**
- [ ] A notification comes at the chosen hour and opens Learn
- [ ] After changing the language or the hour the next one matches

**System**
- [ ] Dark theme, large text, VoiceOver: the shutter and all icons have names
- [ ] VoiceOver: a word can be heard and deleted through the actions of its row, the word of the day can be saved
- [ ] A phone call or locking the screen during a scan does not break the camera
