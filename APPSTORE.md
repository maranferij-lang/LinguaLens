# Releasing on the App Store

No Mac is needed: EAS builds in the cloud. First finish [DEPLOY.md](DEPLOY.md): the reviewer must be able to scan.

## 1. Apple

1. Join the [Apple Developer Program](https://developer.apple.com/programs/enroll/), $99 a year. Verification takes from hours to a couple of days. Your **Team ID** is on the [membership page](https://developer.apple.com/account).
2. App Store Connect → **Business**: sign the **Paid Apps Agreement**, add a bank account and tax forms. Until its status is Active, the App Store returns no subscriptions and the paywall says that the store is unavailable.
3. If you sell in the European Union, fill in the trader status (Digital Services Act). Apple shows a trader's contacts on the app page.
4. Register the bundle id, otherwise it is missing from the list in the next step: [developer.apple.com](https://developer.apple.com/account/resources/identifiers/list) → Identifiers → **+** → App IDs → App, explicit bundle id `com.marik.lingualens`, tick **Push Notifications**.
5. Create the app: **My Apps → +**. Name `LinguaLens`, bundle id `com.marik.lingualens`, primary language English (U.S.), then add Ukrainian, German and Spanish. If the name is taken, use for example `LinguaLens: Scan & Learn`.
6. Put the numeric Apple ID of the app and the Team ID into `eas.json` instead of the two `FILL_IN_…`.

## 2. Subscriptions

App → **Subscriptions** → one group `LinguaLens Pro`. In it four subscriptions, all on **the same level**:

| Product ID | Duration | Price (USA) |
|---|---|---|
| `com.marik.lingualens.pro.year` | 1 year | $34.99 |
| `com.marik.lingualens.pro.quarter` | 3 months | $16.99 |
| `com.marik.lingualens.pro.month` | 1 month | $6.99 |
| `com.marik.lingualens.pro.week` | 1 week | $4.99 |

- The ids must match letter by letter. An id cannot be reused after deletion.
- For the year add an **introductory offer**: free, 1 week, new subscribers, all countries.
- For each one: name and description in all four languages, a screenshot of the paywall for the reviewer.
- The group itself needs a name too: `LinguaLens Pro` → Localization, display name `LinguaLens Pro` in all four languages. Every subscription must say **Ready to Submit**, not Missing Metadata.
- Turn on **Billing Grace Period** (16 days) in the group. The server already understands it.
- **The first subscriptions are reviewed only together with a version of the app.** On the version page add all four in "In-App Purchases and Subscriptions" before sending it. Forgetting this is the most common reason for a rejection.
- Set the address for App Store Server Notifications: [DEPLOY.md](DEPLOY.md), step 6.

## 3. Build

```powershell
npm run doctor
```

```powershell
npm run build:ios
```

```powershell
npm run submit:ios
```

EAS offers to create certificates, answer Yes. Then the build appears in TestFlight. Go through the checklist in [TESTING.md](TESTING.md) on a real iPhone. In TestFlight purchases are free, and a subscription renews about once a day whatever its length. With a sandbox account a year lasts about an hour.

**For every update after the first release** raise `version` in `app.json` (`1.0.0` → `1.0.1`) and create the same version in App Store Connect. EAS raises only the build number, and Apple does not accept new builds of a version that is already on sale.

## 4. App page

| Field | Value |
|---|---|
| Category | Education, second one Reference |
| Privacy Policy URL | `https://YOUR-ADDRESS.run.app/privacy` |
| Support URL | `https://YOUR-ADDRESS.run.app/support` |
| License | Apple's standard EULA |
| Screenshots | 6.9" iPhone, 1320 × 2868 or 1290 × 2796, 3 to 10. Real screens of the app: scan result, dictionary, flashcards, word of the day |
| Age rating | answer the questionnaire honestly. The app has no user communication, no web browsing and no gambling. Mention AI if it asks |
| Kids category | no: it is not compatible with sending photos to an AI provider |

**End of the description, required for subscriptions:**

```
LinguaLens Pro is an optional auto-renewing subscription. Payment is charged to your Apple Account. It renews unless cancelled at least 24 hours before the end of the period.
Terms: https://YOUR-ADDRESS.run.app/terms
Privacy: https://YOUR-ADDRESS.run.app/privacy
```

**Subtitle** (30 characters): `Scan objects, learn words` · `Скануй речі, вчи слова`

**Keywords** (100 characters, no spaces after commas, no words from the name): `vocabulary,language,learn,camera,translate,flashcards,spanish,german,words,pronunciation,photo,quiz`

## 5. App Privacy

"Do you collect data?" **Yes**. "Tracking?" **No** everywhere. This must agree with `privacyManifests` in `app.json`.

| Type | Linked to the person | Purpose |
|---|---|---|
| Contact Info → Email Address, Name | yes | App Functionality |
| User Content → Photos or Videos | no | App Functionality |
| User Content → Other User Content (saved words) | yes | App Functionality |
| Identifiers → User ID (the id of the account) | yes | App Functionality |
| Identifiers → Device ID (the random id of the installation) | yes | App Functionality, Analytics |
| Purchases → Purchase History | yes | App Functionality |
| Usage Data → Product Interaction | yes | Analytics |
| Diagnostics → Crash Data | yes | Analytics |

Usage statistics are on by default. Turning them off in Settings also erases what the server has. In the EU an id stored on the phone for statistics may require consent beforehand (ePrivacy). If you want no risk there, set `analytics: false` as the default in `src/useLingua.js`, but then the KPIs are measured only on those who turned it on. This is your decision, better with a lawyer.

## 6. Notes for the reviewer

No sign-in is needed, so leave the demo account empty. Paste this:

```
The app works without an account.
1. Point the camera at any object (a cup, a chair) and tap the shutter. Before the first photo the app asks for consent to send it to Google Gemini (third-party AI). The photo is not stored.
2. Save the word. It appears in Words and in Learn.
3. Subscriptions: Settings > Get Pro. The free plan has 5 scans a day; the paywall also opens after the fifth scan.
4. Account deletion: Settings > Delete account (visible after signing up; any email works, no confirmation is needed).
5. Notifications are local: one word a day.
```

## 7. What Apple usually asks about here

| Guideline | Where it is done |
|---|---|
| 5.1.2(i) consent before sending data to third-party AI | the window before the first scan names Google Gemini |
| 5.1.1(ii) a consent can be taken back | Settings → Data → Stop sending photos to AI |
| 5.1.1(v) account deletion | Settings → Delete account |
| 3.1.2 subscription terms | price, period, trial end date, Terms and Privacy on the paywall |
| 3.1.1 restore purchases | the paywall |
| 5.1.1(iv) permission texts | camera text in four languages, the button before the system question says "Continue" |
| 2.1 completeness | the server must be running and the subscriptions attached during the review |

Choose a manual or phased release, so that the first day is under your control. The first submission often comes back with a question: answer in Resolution Center, this is normal.
