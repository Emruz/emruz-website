# Motiv backend on emruz.com: setup

The site hosts Motiv's licensing API, checkout, member sign-in, the `/activate`
pairing page, the account page and an admin view. Code lives in `src/lib/server/`,
`src/app/api/`, `src/app/auth/` and the pages under `/activate`, `/signin`,
`/account` (what the customer bought) and `/admin/motiv`. Every variable is listed in `.env.example`.

## 1. Database (Netlify Database)
The `@netlify/database` package is installed, so Netlify provisions a Postgres database on the next deploy and sets `NETLIFY_DB_URL`. Migrations in `netlify/database/migrations/` are applied automatically before each deploy is published (deploy previews get their own database branch). Never edit a migration once it has been applied; add a new numbered file.

Check with `npx netlify db status`.

## 2. Lease signing key
Set `MOTIV_LICENSE_PRIVATE_KEY` in Netlify (Site settings > Environment variables, mark it secret) to the contents of `license-keys/private.pem` from beside the Motiv repo. `MOTIV_LICENSE_KID=k1`. Never commit the key.

Check signing still matches the app: `npm run test:lease` (uses the test vectors copied from the Motiv repo into `tests/`; copy them again whenever the app regenerates them).

## 3. Stripe
1. Turn on Stripe Tax and add your tax registrations.
2. Create the Motiv Pro prices: $9/month recurring, $99/year recurring, $299 one-time, as one product with three prices or as three products. Set each price's tax behavior. Give each price a lookup key: `motiv_monthly`, `motiv_annual`, `motiv_lifetime` (for example `stripe prices update price_… --lookup-key motiv_monthly`, adding `--live` in live mode). The site finds the prices by these keys in whichever Stripe account its secret key belongs to, so nothing is entered on the site (#87). `/admin/motiv` health lists a missing key or a price that doesn't fit its plan (active, USD, monthly, yearly or one time). The lifetime is a founder offer (#138): checkout refuses it once the **Motiv Pro lifetime places** are sold or after its **last day** (both on `/admin/settings`, 152 and 2027-12-21 by default). Lifetimes already sold keep working.
3. Add a webhook endpoint `https://emruz.com/api/stripe/webhook` for: `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.updated`, `customer.subscription.deleted`, `charge.refunded`, `charge.dispute.closed`. Put its signing secret in `STRIPE_WEBHOOK_SECRET`.
4. Configure the Customer Portal (Settings > Billing > Customer portal): allow cancel, update payment method and invoice history.
   Automatic renewal law (California, as amended by AB 2863): every subscription checkout (Motiv, kits, Emruz Suite) has Stripe's required terms box, labelled with the renewal terms and how to cancel (`src/lib/server/renewal-core.ts`), and Stripe records the acceptance on the Checkout Session. It needs a terms of service URL (`https://emruz.com/terms`) under Settings > Public details. The acknowledgment emails say how to cancel. For the annual reminder, turn on **Send emails about upcoming renewals** under Settings > Billing > Subscriptions and emails, and under Payment method updates choose **Use your own custom link** with `https://emruz.com/account` (done in live 2026-12-12 except the link, which is set after #180 deploys).
5. Set `STRIPE_SECRET_KEY`. Use test-mode keys first; `stripe listen --forward-to localhost:8888/api/stripe/webhook` works with `netlify dev`.
6. When ready to sell, turn on Motiv sales open on `/admin/settings` (no redeploy). Until then /motiv shows prices with "Get notified at launch".

## 4. Email (Resend)
Create a Resend account, verify the emruz.com domain (DNS records), set `RESEND_API_KEY` and `EMAIL_FROM`. Without a key in development, emails print to the server log.

## 5. Sign-in providers
Redirect URIs are `https://emruz.com/auth/callback/<provider>`. A provider's button appears only when its variables are set; the email link always works.

- **Microsoft:** Entra admin center > App registrations > New. Supported account types: "Accounts in any organizational directory and personal Microsoft accounts". Web redirect URI as above. Create a client secret. Under Token configuration add optional ID token claims `email` and `xms_edov` (without `xms_edov`, Microsoft emails are treated as unverified and won't auto-link to purchases; users can still add their purchase email from `/account#claim`).
- **Google:** Google Cloud console > APIs & Services > Credentials > OAuth client ID (Web). Authorized redirect URI as above. Publish the consent screen.
- **Apple:** Apple Developer > Identifiers: an App ID with Sign in with Apple, then a Services ID (this is `APPLE_CLIENT_ID`) with emruz.com as domain and the redirect URI as above. Keys: create a key with Sign in with Apple, download the .p8 (`APPLE_PRIVATE_KEY`), note its Key ID (`APPLE_KEY_ID`) and your Team ID (`APPLE_TEAM_ID`).

## 6. Admin
Set `ADMIN_EMAILS` to your email. Sign in and open `/admin/motiv` (also linked from your account page) to search, grant complimentary subscriptions, revoke, reinstate, change seats and remove computers.

## 7. Crash reports
Create a fine-grained GitHub token (resource owner Emruz, repository Emruz/motiv only, permission Issues: Read and write) and set it as `MOTIV_CRASH_GITHUB_TOKEN`. Create a `crash` label in that repo. The repo is private, so reports are visible only to its collaborators; `MOTIV_CRASH_REPO` overrides it. Without the token, `/api/motiv/v1/crash-reports` answers `server_error` and the app says it couldn't send.

## 8. Update feed
Create a fine-grained GitHub token: resource owner Emruz, repository access Only select repositories > Emruz/motiv-releases, permission Contents: Read-only (Metadata: Read-only is added automatically). Set it as `MOTIV_RELEASES_GITHUB_TOKEN` in `.env.local` and in Netlify (same value for all deploy contexts, Contains secret values). The repo is public, so the feed works without it, but GitHub's anonymous limit (60 requests an hour) is shared with other sites on Netlify's addresses. The minimum version sent to the app is the Minimum Motiv version setting on `/admin/settings`; empty uses `min_version` from `latest.json`. Available after `npm run ship` merges #166.

## How it fits together
- **Purchase:** /motiv Buy > Stripe Checkout > webhook creates the subscription, attaches it to the account with that email (creating one if needed) and emails the subscription ID.
- **Register a computer:** Motiv calls `/api/motiv/v1/pair/start` and shows a code > the customer signs in at `/activate`, picks a subscription and approves > Motiv's next poll receives the lease.
- **Check-in:** Motiv calls `/api/motiv/v1/checkin` daily and gets a fresh lease (Lease length setting, 30 days by default; lifetime leases are perpetual), or an error (revoked, canceled, expired, past due) that turns Pro off.
- **Update feed (#166):** Motiv calls `GET /api/motiv/v1/update/{target}/{arch}/{current_version}` (target darwin, windows or linux; arch aarch64 or x86_64), with an optional `?bundle=` (app, nsis, msi, appimage or deb; any other value is ignored). The server reads `latest.json` from the latest Emruz/motiv-releases release (cached 10 minutes) and answers Tauri updater JSON, flat: `version`, `notes`, `pub_date`, `min_version`, and the `url` and `signature` of the `{target}-{arch}-{bundle}` platform entry, or of `{target}-{arch}` when there is none, or 204 when the app is up to date, the platform isn't in the file, or the release has no `latest.json` (logged, not an error). Urls are taken from the file, never built, and only motiv-releases download urls are passed on. Each check adds one to a daily total per version, target and arch; after installing, Motiv posts `from_version`, `to_version`, `target`, `arch`, `result` (success or failure) and `tier` (free or pro) to `POST /api/motiv/v1/update/report`, also kept as daily totals. No IP, device or account is stored; a global cap of 20,000 an hour stops a flood. Admins see both on `/admin/motiv/updates`.
- **Crash reports:** when the user chooses Send, Motiv posts to `/api/motiv/v1/crash-reports`. The server checks and scrubs it, then comments on the open issue with the same `crash-signature` in Emruz/motiv (private) or opens a new one. Rate limited per IP (5/min, 20/hour) and overall (200/hour).
- **Refunds:** a full refund or lost dispute on a lifetime purchase revokes it automatically. For monthly and annual, cancel in Stripe (or revoke in admin).
- **Apple Hide My Email:** the account page lets a signed-in user prove a purchase email by link, which moves those purchases to their account.

## Privacy and security pages
- `/motiv/privacy` is the Motiv privacy policy; `/motiv/security` (#133) is the one-table sheet for security reviewers listing every outbound connection the app makes. Both were checked against Emruz/motiv main. When Motiv adds or changes a connection, update both pages and the host list in `tests/motiv-security.test.mts` in the same change.

## Not done yet
- Downloads on the account page (waiting for public releases).
- Privacy and Terms pages: the footer links to /privacy and /terms, which don't exist yet. Motiv's PRIVACY_POLICY.md and EULA.md should be published there before selling.
