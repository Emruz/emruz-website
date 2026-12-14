# Emruz Suite (#140)

Motiv Pro, Motiv Brain and Kit Pass (every kit pack, including packs added later) in one purchase, per person. Page: `/suite`. Terms: section 6 of `/terms`.

## Prices

| Plan | Price | Stripe lookup key | How it's sold |
|---|---|---|---|
| Monthly | $29 | `suite_monthly` | Checkout, from Motiv Brain's release |
| Yearly | $279 | `suite_annual` | Checkout, from Motiv Brain's release |
| Founder lifetime | $799 | `suite_founder_lifetime` | Reservation (`docs/launches.md`), charged at release |

All three prices are on Stripe product `emruz_suite`, tax code `txcd_10202003` (downloadable software, business use), tax behavior exclusive. Bought separately the same cost $43 a month, $447 a year or $1,197 as three founder lifetimes. The amounts are in `src/content/suite.ts`, `src/lib/server/suite-core.ts` and `product_offers` (migration 050); `tests/suite.test.mts` checks they agree. Checkout refuses a monthly or yearly price whose amount doesn't match the page.

## Setup

1. Stripe: the product and three prices above, in the sandbox and in live, with the same lookup keys.
2. Founder lifetime: open it on `/admin/launch` (product Emruz Suite). Places and last day are **Emruz Suite founder places** and **last day** on `/admin/settings` (152, 2027-12-21). Close it, which emails founders and charges them 7 days later, together with the Motiv Brain founder offer at Brain's release.
3. Monthly and yearly: turn on **Emruz Suite monthly and yearly on sale** on `/admin/settings` at Brain's release.
4. No new environment variables and no new webhook events.

## How it works

- **One subscription:** a suite purchase is a row in `subscriptions` with `edition = 'suite'`: one subscription ID, the usual seats, devices, pairing, account page and admin pages. Checkout metadata is `product: suite`; the webhook handles it like a Motiv purchase.
- **Lease:** `MOTIV2`, unchanged fields. `features` adds `brain`, so current Motiv builds still validate it (they ignore feature names they don't know). Motiv Brain unlocks from it once Emruz/motiv-brain#54 ships.
- **Kits:** not stored as kit entitlements. `entitlementsFor` adds every pack (`all`, following new releases) while the suite subscription would get a lease, so cancelling (at the end of the paid period), past due beyond grace, a refund or a lost dispute ends the kits with Pro and Brain. A suite lifetime counts as a kits lifetime for the connected-app limit. The kits checkout refuses kits the suite already covers.
- **Plan switches:** a Customer Portal switch to a `motiv_` price sets the edition to `pro` (no more Brain or kits), and to a `suite_` price sets `suite`. Any other price leaves it as it is.
- **Sign-in:** checkout needs an Emruz account, since the kits belong to it. An account that already has a live suite can't buy another. Two checkouts started from two tabs can both get past that check, so the webhook checks again: a second suite is cancelled at Stripe and its payment refunded in full, logged as `suite_duplicate_refunded` and emailed to the buyer. If no payment is found (a 100% promotion code), the log line says to check it in Stripe.
- **Founder lifetime:** a reservation like Motiv Brain's. When paid, `grantSuiteLifetime` creates a lifetime suite subscription (`reservation_id` unique, so once only) and emails the subscription ID; the launch job retries a paid reservation with no subscription. A refund or lost dispute revokes it by payment intent, or through the reservation's invoice. Suite lifetimes are not counted as Motiv Pro lifetimes.
- **Migration 050:** `subscriptions.edition` (default `pro`) and `subscriptions.reservation_id`, the `emruz-suite` waiting list product and its closed founder offer. The previous deploy runs unchanged; on a rollback, the Emruz Suite tab on `/admin/launch` fails until the fix is redeployed, and nothing else changes.
