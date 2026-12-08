# Product launches (#114)

Waiting lists for any product, a founder's offer reserved with a saved card and charged at release, a free command-line beta with its own licences, and updates to each group. Admin: `/admin/launch`. Requirement: `product/pm/requirements/brain-page.md`.

## Setup

1. **Stripe prices** (sandbox and live), product `motiv_brain`, tax code `txcd_10202003`, found by lookup key:
   `brain_monthly` ($9/month), `brain_annual` ($99/year), `brain_founder_lifetime` ($199), `brain_beta_lifetime` ($99). There is no regular Brain lifetime: every lifetime is a founder offer (#138).
   The founder's and beta keys and amounts are stored in `product_offers` (migration 043); keep them in step with Stripe.
2. **Webhook:** no new events. Reservations use `checkout.session.completed` (setup mode, `metadata.kind = reservation`), the release-day charge goes through an invoice (`invoice.paid`, `invoice.payment_failed`, `metadata.kind = reservation`), and the beta offer uses `checkout.session.completed` (`metadata.kind = beta_offer`). Refunds and lost disputes revoke the licence.
3. **`LAUNCH_TICK_SECRET`** in Netlify (secret) and locally: any long random string. `netlify/functions/launch-tick.mts` calls `/api/launch/tick` with it every 15 minutes.
4. **`LINK_SIGNING_SECRET`** in Netlify (secret) and locally: 32+ random characters. It signs confirm, leave and cancel links, so no link token is stored. Changing it breaks links already emailed.
5. **Terms:** section 4 of `/terms` covers reservations and the beta.

## How it works

- **Waiting list:** `WaitlistForm` takes a product key, the page path (source) and optional questions (AI tools, beta). Double opt-in; consent wording stored with the sign-up; one-click leave; covered by privacy export, erasure and opt-out. New product: add it on `/admin/launch`, then place the form. Admin shows counts by page and AI tools, exports CSV and sends the launch notice once.
- **Founder's offer:** hidden until shown in admin. "Reserve my place" goes to Stripe Checkout in setup mode: card saved in Stripe, nothing charged, price locked, places enforced under a row lock. Places and the last day to reserve are the **Motiv Brain founder** settings on `/admin/settings` (#138, 152 and 2027-12-21 by default); `product_offers.founder_cap` and `regular_lifetime` are no longer read. A checkout started on the last day still counts. The page compares the founder price to the yearly plan. Reserving again with the same email replaces the card. Founders cancel from the link in their emails (a button on the page, so link scanners can't cancel).
- **Close the offer** when the release build is ready: the launch announcement goes to every founder (small cancel line at the bottom) and cards are charged automatically 7 days later through a Stripe invoice (sales tax, receipt). No postpone. A failed charge emails the invoice's payment link; the place is held 14 days, then released and the invoice voided. Paid founders get a lifetime licence key by email.
- **Project cancelled:** cancels every reservation, removes every saved card, emails each founder. Final; not available after charges have run.
- **Beta:** applicants tick the beta box on the form; approve up to the product's beta places in admin, which emails a beta licence key. The CLI checks in at `POST /api/brain/v1/checkin` `{ key, device_id, device_name?, platform? }` and gets a `BRAIN1` lease (14 days, never past the end of the beta), up to 3 computers per licence. At release testers are offered the $99 lifetime for 14 days (reminder 3 days before the end); the beta licence then stops working. The beta tester lifetime is a founder offer too (#138): it also stops at the **Motiv Brain beta tester lifetime** places or last day on `/admin/settings`. If it has closed by release, testers get a release email without the offer and no reminder. Buying keeps the same key.
- **Leases:** `BRAIN1.<kid>.<payload>.<signature>`, signed with the Motiv licence key over `BRAIN1.` plus the payload, so a Brain lease can't be relabelled as a Motiv `MOTIV2` lease. Motiv leases are unchanged.
- **Updates:** compose in admin, choose founders, beta testers and/or the waiting list (one copy per address), optionally show it on the product page.
- **Nothing usable is stored:** links are HMAC-signed over the record id (`LINK_SIGNING_SECRET`); licence keys are stored as a SHA-256 hash plus the last four characters and appear only in the email that sends them. A lost key is replaced from `/admin/launch` (Licences, "Send a new key"), which ends the old key and frees its computers. Migration 044.
