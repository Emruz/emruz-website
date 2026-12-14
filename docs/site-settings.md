# Site settings (#74)

Business settings live in the database (`site_settings`, migration 027) and are changed on `/admin/settings`. A change is live within a minute, with no redeploy: pages read the settings from a snapshot in Netlify Blobs so a page view doesn't wake the database (#179, `docs/database-sleep.md`). Changing them needs an admin who signed in recently. Every change is recorded in the `events` table (kind `setting_changed`, with who, the old value and the new value) and listed under Recent changes on the page. An empty field uses the default.

| Setting | Replaces | Default | Checked |
|---|---|---|---|
| Kits sales open | `KITS_SALES_OPEN` | Off | On or off |
| Hold kits at release | `SKILLS_REF` | Not held (newest release) | A tag that loads and passes its checksums, like v26.12.9 (older releases v2026.12.8) |
| Motiv sales open | `MOTIV_SALES_OPEN` | Off | On or off |
| Windows installer signed | none (#116) | Off | On or off. Off shows the SmartScreen note on `/motiv/download`; turn it on once the Windows build is code-signed |
| Computers per new licence | `MOTIV_DEFAULT_SEATS` | 2 | 1 to 50 |
| Lease length (days) | `MOTIV_LEASE_DAYS` | 30 | 1 to 60. `/motiv`, home and `/security#motiv` show this as the offline period |
| Past-due grace (days) | `MOTIV_PAST_DUE_GRACE_DAYS` | 7 | 0 to 30 |
| Motiv Pro lifetime places (#138) | None (new) | 152 | 1 to 9999. Counts every Motiv Pro lifetime bought through Stripe, refunded or not, including those bought before #138; staff grants don't count |
| Motiv Pro lifetime last day (#138) | None (new) | 2027-12-21 | A real day (UTC); a past day ends the offer |
| Motiv Brain founder places (#138) | None (new) | 152 | 1 to 9999. Reservations that hold a place. Replaces `product_offers.founder_cap`, which is no longer read |
| Motiv Brain founder last day (#138) | None (new) | 2027-12-21 | A real day (UTC); a past day stops new reservations |
| Motiv Brain beta tester lifetime places (#138) | None (new) | 152 | 1 to 9999. Beta licences upgraded to lifetime; refunded ones count |
| Motiv Brain beta tester lifetime last day (#138) | None (new) | 2027-12-21 | A real day (UTC). The offer ends at this day or the end of the beta window, whichever is first |
| Kits lifetime places (#138) | None (new) | 152 | 1 to 9999. Was `kits.lifetimeCap` in `config.ts`; refunded ones count |
| Kits lifetime last day | `KITS_LIFETIME_UNTIL` | 2027-12-21 (was 2027-12-31) | A real day (UTC); a past day ends the offer |
| Sales tax at checkout | `STRIPE_AUTOMATIC_TAX` | On | On or off (off only in a sandbox) |
| Contact form to | `CONTACT_TO` | info@emruz.com | One email address |
| Assessment notices to | `ASSESSMENT_NOTIFY_TO` | sales@emruz.com | One email address |
| Security alerts to | `ALERT_EMAILS` | Not set (`ADMIN_EMAILS`) | Up to 20 addresses, comma-separated |
| Reply-to address | `EMAIL_REPLY_TO` | info@emruz.com | One email address |
| Sales leads to (#96) | None (new) | sales@emruz.com | One email address |
| Support requests to (#96) | None (new) | support@emruz.com | One email address |
| Daily email budget (#149) | None (new) | 80 | 0 to 9999. Once today's sends (UTC day, as Resend counts) reach it, newsletter and waiting list confirmations, chat emails, notices and alerts wait; sign-in links, receipts and licences still go. See `/admin/email` |
| Hold the knowledge base at release (#98) | None (new) | Not held (newest release) | A release this site has read, like v2026.11.3 |
| Idle sign-out (minutes) (#177) | None (new) | 30 | 5 to 480. Group **Sign-in**. See below |
| Chat digest to (#97) | None (new) | Not set (security alert addresses, or `ADMIN_EMAILS`) | Up to 20 addresses, comma-separated |

The ten founder lifetime settings (#138, #140) are grouped as **Founder lifetimes**. Every lifetime is a founder offer: it stops selling at its places or after its last day, whichever comes first, and the pages that sell it show the places left and the last day. **Emruz Suite founder places** and **last day** (#140, 152 and 2027-12-21) limit the suite founder reservations.

**Emruz Suite monthly and yearly on sale** (#140, group **Emruz Suite**, default off) shows the Subscribe buttons on `/suite`. Turn it on at Motiv Brain's release. See `docs/suite.md`. The group also holds **Kits lifetime connected apps** (#164, default 3): the most apps an account holding the kits lifetime can have connected at once.

**Idle sign-out (minutes)** (#177): admin, workbench and partner pages sign out after this many minutes with no typing, clicking or scrolling in any open tab of the site (tabs share the last activity through `localStorage`). The tab saves unsaved form changes, ends the session on the server (`POST /auth/signout`) and goes to `/signin?reauth=1`, which returns to the page and restores the changes. A page reads the period from `/api/me` when it loads, so a change applies to each page from its next load. Admin sessions still end on the server after 2 hours with no requests and 12 hours after sign-in, whatever this is set to. So that an admin typing on one page doesn't hit the 2-hour limit, input within 15 minutes of it sends one `POST /api/session/touch`, which slides the session and returns the new end; an idle tab sends nothing, and the 12-hour limit can't be extended this way. These pages don't poll: they ask `/api/me` on load, before a submit and on tab focus (at most once a minute), and a timer shows the "sign in again" banner when the session or step-up ends.

The kits launch date (#71) is stored here too, as `kits_launch_date`, and is set on `/admin/kits`.

Until a setting is saved on `/admin/settings`, the site reads the Netlify variable it replaced (if set and valid), so nothing changes on deploy. Once saved, the database value wins. The page shows each value in effect and where it comes from (saved, Netlify variable or default), and fills the form with any Netlify value still in effect, so saving the form keeps it. Choosing Default or emptying a field while the Netlify variable is still set saves an explicit clear, so the default applies and the variable no longer does. The page names any variable still set in Netlify so it can be removed after its value is saved.

If the database can't be read, the site uses the last values it read and tries again after 5 seconds. A server instance that has never read them uses the Netlify variables and defaults, and the kits keep serving the last good release rather than move to the newest, since the release hold is unknown.

## Kept in Netlify

Secrets, the database URL, `ADMIN_EMAILS`, values paired with a secret (`MOTIV_LICENSE_KID`, `MCP_TOKEN_KID`, `SKILLS_REPO`, `MOTIV_CRASH_REPO`, OAuth client IDs, `EMAIL_FROM`), and platform and build-time values (`SITE_URL`, `NEXT_PUBLIC_SITE_URL`). See `.env.example`.

## Moving production over

1. After the deploy, open `/admin/settings` and enter the values that were set in Netlify (sales switches, sales tax, any addresses). Until then the defaults apply: sales closed. Motiv prices are not settings: they are found by Stripe lookup key (#87).
2. Remove the old variables from Netlify: `npx netlify env:unset <NAME>` for each one the page lists. No redeploy is needed for this.
