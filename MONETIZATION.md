# LinguaLens Pro

Code: `src/plans.js`, `src/limits.js`, `src/purchases.js`, `src/PaywallScreen.js`, `server/quota.js`, `server/subs.js`.

## Prices

The app shows whatever the App Store returns for the person's country. These are the prices to enter in App Store Connect:

| Plan | Product id | Price | Per year |
|---|---|---|---|
| **Year**, 7 days free | `com.marik.lingualens.pro.year` | $34.99 | $35 |
| 3 months | `com.marik.lingualens.pro.quarter` | $16.99 | $68 |
| Month | `com.marik.lingualens.pro.month` | $6.99 | $84 |
| Week | `com.marik.lingualens.pro.week` | $4.99 | $259 |

The discount on the paywall is calculated from real prices against paying monthly. Nobody sees a trial who has already used one.

## Free and Pro

We limit what costs us money and what shows the value of what has been collected. We do not limit what brings a person back every day.

| | Free | Pro |
|---|---|---|
| Scans per day | 5 | no limit for a person (300 a day against bots, `PRO_SCANS_PER_DAY`) |
| Words in the dictionary | 100 | no limit |
| Languages at once | 1 | all 29 |
| Word of the day, flashcards, quiz, pronunciation | yes | yes |

A failed scan or a photo without an object does not use up a scan. The scan limit is enforced by the server, the other two by the app.

If Pro ends, nothing is deleted: all words stay and can be reviewed, only new ones cannot be added above the limit.

## Rules of the paywall

- It opens before the shot, not after it: a refusal after the work is done looks like a trick.
- The title names the wall the person has hit: scans, dictionary, second language.
- The full price and the date of the first charge are next to the button.
- The close button is large and works at once.
- The number of scans left appears over the camera only when it is 3 or fewer.
- Two days before the trial ends a reminder comes, if notifications are allowed.

## Cost

The AI bill is the only cost that grows with users. Its ceiling per day is `MAX_SCANS_PER_DAY` × the price of one scan. Free scans stop at 70 % of that number, the rest is kept for subscribers. The word of the day adds short text requests, at most `MAX_WORDS_PER_DAY`, and each is paid for only once. Find the price of one scan in the Gemini bill after the first hundred scans: divide the amount by the number of scans.

## Later

Ideas in the order of value for the money, to be decided by numbers from [KPI.md](KPI.md): several words from one photo; a lock screen widget with the word of the day; topics; shared word sets; conversation from saved words.
