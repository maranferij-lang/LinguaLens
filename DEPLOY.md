# The server on Google Cloud Run

After this the app works anywhere, not only on your Wi-Fi. All commands are for PowerShell on Windows.

## 1. Google Cloud, once

1. Install the [Google Cloud CLI](https://cloud.google.com/sdk/docs/install) and sign in:

   ```powershell
   gcloud init
   ```

2. Turn on [billing](https://console.cloud.google.com/billing) for the project and create a [budget with an alert](https://console.cloud.google.com/billing/budgets). An alert does not stop spending. `MAX_SCANS_PER_DAY` does.
3. Create the database: [Firestore](https://console.cloud.google.com/firestore) → **Create database** → **Native** mode, id `(default)`, region `eur3`. Security rules: locked (`allow read, write: if false`). Only the server uses it.
4. Let the server into the database. Put your project id and [project number](https://console.cloud.google.com/home/dashboard) instead of the capital letters:

   ```powershell
   gcloud projects add-iam-policy-binding PROJECT_ID --member "serviceAccount:PROJECT_NUMBER-compute@developer.gserviceaccount.com" --role roles/datastore.user
   ```

## 2. Gemini with billing

Turn on billing for the project of your key in [Google AI Studio](https://aistudio.google.com/apikey). This is required before the first real user: on the free tier Google may use the photos to improve its products, and its terms allow serving users in the EEA, the UK and Switzerland only on the paid tier. The privacy policy relies on this too. The same terms require API users to be 18 or older and forbid services aimed at minors, so the app must not be marketed to children.

## 3. Settings of the server

Create `server/env.yaml`. It is ignored by git. Generate each random string separately:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

```yaml
PROVIDER: gemini
GEMINI_API_KEY: "..."
FIRESTORE_PROJECT: "PROJECT_ID"
AUTH_SECRET: "random string 1"
APP_TOKEN: "random string 2"
ADMIN_TOKEN: "random string 3"
SUPPORT_EMAIL: "an address you read; it is public"
LEGAL_NAME: "your name or company"
RESEND_API_KEY: "..."
MAIL_FROM: "LinguaLens <no-reply@your-domain>"
MAX_SCANS_PER_DAY: "5000"
```

All variables are explained in `server/.env.example`. In the cloud the server refuses to start without `GEMINI_API_KEY`, `FIRESTORE_PROJECT`, `AUTH_SECRET`, `APP_TOKEN` or `SUPPORT_EMAIL`, and the log says which one is missing.

- `AUTH_SECRET` must never change: everybody would be signed out.
- [Resend](https://resend.com) sends password reset codes. It needs a domain of yours. Without it the app honestly says that recovery is unavailable.

## 4. Deploy

```powershell
cd "$HOME\Documents\LinguaLens\server"
```

```powershell
gcloud run deploy lingualens-server --source . --region europe-central2 --allow-unauthenticated --max-instances 3 --memory 512Mi --timeout 60 --env-vars-file env.yaml
```

Answer `y` when asked to enable services. If the build stops with a permission error, give the same service account the role `roles/run.builder` with the command from step 1.4.

The command prints an address like `https://lingualens-server-xxxxx-lm.a.run.app`. Open in a browser:

- `/health` → `{"ok":true,"provider":"gemini","store":"firestore"}`. If it says `file`, `FIRESTORE_PROJECT` is missing.
- `/privacy`, `/terms`, `/support` → your name and email are there.

The same command deploys every update. `env.yaml` replaces all variables at once, so keep it complete.

## 5. Tell the app where the server is

These commands run in the root of the project, not in `server`. Otherwise they create a second EAS project, and the build of the app does not find the address.

```powershell
cd "$HOME\Documents\LinguaLens"
```

```powershell
npm install -g eas-cli
```

```powershell
eas login
```

```powershell
eas init
```

It must offer to create a project named `lingualens`. If it says `lingualens-server`, answer no: you are in the wrong folder.

Then, for `production` and again for `preview`:

```powershell
eas env:create --environment production --name EXPO_PUBLIC_API_URL --value https://YOUR-ADDRESS.run.app --visibility plaintext
```

```powershell
eas env:create --environment production --name EXPO_PUBLIC_APP_TOKEN --value YOUR_APP_TOKEN --visibility sensitive
```

No slash at the end of the address. A build without these two stops with a clear message (`app.config.js`).

## 6. App Store notifications

App Store Connect → your app → App Information → **App Store Server Notifications**, version 2, the same address for Production and Sandbox:

```
https://YOUR-ADDRESS.run.app/appstore/notifications
```

Through it the server learns about renewals, refunds and payment problems.

## 7. Watch it

Metrics, described in [KPI.md](KPI.md):

```powershell
curl.exe -H "authorization: Bearer YOUR_ADMIN_TOKEN" https://YOUR-ADDRESS.run.app/admin/kpi
```

Errors: Cloud Run → Logs. They are kept for 30 days by default, and the privacy policy says so: if you change that, change `server/legal.js`. Create log-based alerts for `APP CRASH` and for `severity>=ERROR`.

Changing `APP_TOKEN` cuts off every installed version of the app, so do it only together with an update.

## Another AI provider

`PROVIDER: anthropic` and `ANTHROPIC_API_KEY` in `env.yaml`, `AI_PROVIDER` in `src/config.js`, then a new build of the app: the consent screen must name the company that receives the photo. The privacy policy changes by itself, and the new version asks everybody for consent again.

Versions that are already installed still name the old company. Switch the server only when they are nearly gone, or run a second server for the new version.
