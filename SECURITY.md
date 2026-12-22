# LinguaLens security

## How it is protected

| What | How |
|---|---|
| AI keys | only on the server. The app contains `APP_TOKEN`, which is a filter against strangers and not a secret |
| Passwords | `scrypt` with a separate salt, 8 to 200 characters. The hash never leaves the server |
| Sessions | HMAC-SHA256 token for 180 days, in the Keychain. A new password signs out every other device |
| Password reset | a 6-digit code by email, short-lived, with few attempts. The answer is the same for an unknown address |
| Guessing a password | limits per address and per account |
| AI bill | free scans per installation, a fair-use limit for Pro, and one ceiling for the whole service per day. Free scans stop at 70 % of it, so a flood of free scans cannot switch Pro off. Translations for the word of the day have their own ceiling, `MAX_WORDS_PER_DAY`. Counted in the database, so they survive a restart |
| Subscription | the server checks Apple's signature up to the pinned Apple root certificate. A jailbroken phone cannot declare itself Pro on the server |
| Purchases of one Apple ID | at most 6 accounts and devices |
| Photos | go through the server's memory to the AI provider and are not written anywhere |
| Account deletion | erases the account, the words and the codes at once |
| Statistics | turning them off in Settings erases what the server has |
| Logs | no email, words or tokens |
| Client address | the last entry of `X-Forwarded-For`, which is written by Cloud Run and not by the client |
| Start in the cloud | refused without a database and secrets |

## Known limits

- **A stranger can extract `APP_TOKEN` from the app** and make requests as many "devices". The damage is bounded: limits per address, then `MAX_SCANS_PER_DAY`. If it happens, the next step is Apple App Attest.
- **The 100 words and one language are checked only by the app.** Bypassing them costs us nothing.
- **Rate limits per address live in the memory of one instance.** With `--max-instances 3` the real limit is up to three times higher.
- **`AUTH_SECRET` cannot be rotated** without signing everybody out.

## Before every release

```powershell
git ls-files | Select-String "\.env$|env\.yaml$|\.p8$|\.p12$|data\.json$"
```

```powershell
git grep -nE "AIza[0-9A-Za-z_-]{20}|sk-ant-[a-z0-9]"
```

Both must print nothing. A key that has ever been in git must be replaced, deleting the line is not enough.
