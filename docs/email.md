# Email the site sends (#149)

All email goes through Resend from `src/lib/server/email.ts`. The free plan allows 100 emails a day (UTC day) and 3,000 a month.

## Log and budget

- Every send is logged in `email_log` (migration 045): kind, a keyed hash of the address (HMAC-SHA-256 with a key derived from `LINK_SIGNING_SECRET`), status and time. No addresses are stored. Rows are deleted after 13 months by `purge-deleted`.
- `/admin/email` shows the last 14 days per UTC day and kind, today's sends against the budget, and bot check failures per day by reason (#158).
- **Daily email budget** on `/admin/settings` (default 80). Once today's sends reach it, low-priority kinds are held: not sent and not retried, logged as `held`. Low priority is `newsletter-confirm`, `waitlist-confirm`, `privacy-confirm` (the `/privacy/request` form), `chat-confirm` (the chat lead form's confirmation to the visitor, #160) and `notice` (assessment notices, also on the admin pages). Sign-in links, account, purchase and licence emails, chat lead notices to the team and security alerts always go.
- Batches started by an admin (`sendEmailBatch`) are logged as `batch` and not held.
- Pass `kind` to `sendEmail` for new email. Without it the kind is `other`, which is never held.

## One confirmation a week

Newsletter and waiting list confirmations pass `oncePerDays: 7`. If that kind already went to that address in the last 7 days, nothing is sent (logged as `duplicate`). Waiting lists also pass `scope` (the product), so joining a second list still sends its confirmation. The `/privacy/request` form doesn't use `oncePerDays` (#162): while an unconfirmed request for that address and kind is waiting, a repeat stores and sends nothing, the visitor sees the usual "check your inbox" and the earlier link still works. Once that request is confirmed, closed or 7 days old, a new one is filed and confirmed. A request is kept only once its email went: held at the budget it is removed and the visitor is asked to try again tomorrow; a send error removes it and shows the retry message. Live after `npm run ship` merges the batch. A deletion request from the account page uses kind `account` and always goes. Sign-ups never confirmed are deleted 7 days after the latest request.

## Bot check on public forms

The newsletter (`/insights`), waiting list, contact, privacy request (`/privacy/request`), email sign-in and chat lead forms include `<BotCheck />` and the server calls `passesBotCheck(form, name)`, where `name` is the form (`signin`, `newsletter`, `waitlist`, `contact`, `privacy`, `chat-lead`). The chat lead form (#160) uses the chat module's copy of `BotCheck` and the host's `passesBotCheck`; a second lead from the same address and site within 7 days gets the usual answer and nothing is saved or sent:

1. A hidden `website` field that people never see. Filled in means a bot.
2. A proof of work: on the first focus in the form, the browser fetches a challenge from `/api/bot-check` and finds the number that hashes to it (about 25,000 SHA-256 hashes, a second or two on a phone). Same scheme as ALTCHA, written in the site so nothing loads from another domain.
3. A minimum fill time of 2 seconds from the challenge, and a maximum age of 30 minutes.
4. Each answer works once (an insert into `rate_limits`, purged after 2 days). A second click while the form waits is ignored.

Timing in the browser uses its own clock from when the challenge arrived, so a wrong clock can't loop or hang the form. If the challenge can't be fetched or solved, the form shows an error and doesn't submit. `/api/bot-check` allows 300 challenges an hour per IP.

The challenge is signed with a key derived from `LINK_SIGNING_SECRET`, so no new environment variable is needed. A form that fails gets the normal "check your email" answer and nothing is sent.

### Failed checks (#158)

Each failure is logged as an `events` row of kind `bot_check_failed` with `detail` holding the reason and the form only, never the address or the answer. Reasons: `missing` (no answer, or one that isn't valid JSON: usually the browser didn't solve it), `signature` (not signed by this server), `answer` (wrong number), `too-fast` (posted under 2 seconds after the challenge), `expired` (challenge older than 30 minutes), `replay` (answer already used) and `honeypot` (hidden field filled in).

Logging is capped at 20 per reason per hour with a counter in `rate_limits` (key `bot-fail:<reason>`, no rate-limit alert). The 21st is logged with `capped: true`; after that nothing until the hour is up, so a flood can't fill the log. Each server instance also stops touching the database for that reason once it has seen 21 in the hour. If logging fails the form still gets its normal answer and the function log shows `bot check: could not log a failure`.

**Admin → Email** (`/admin/email`) shows the last 14 days per UTC day and reason, with the forms they came from; a `+` means the cap was hit. A rise in `missing` or `expired` on one form only usually means that form is broken. Rows are deleted with other events after the log retention period. The query uses the `events_kind_at_idx` index on kind and time (migration 048, #167). Live after the batch ships.

## Sign-in

- The header shows Sign in (#154). `/signin` shows Google and Microsoft only; there is no visible email link, because each link costs a send.
- The email form shows on the local dev server (no providers set up), and with `/signin?method=email`, which nothing links to (typed by hand for testing on preview and production). Invite and purchase emails link to the plain `/signin`. Email sign-in errors keep it open.
- At most 20 sign-in links an hour from one IP (checked first), and 5 an hour and 10 a day to one address.

## Account email changes (#157)

Goes live after `npm run ship` merges the batch with #157.

- Adding an address, making one the default or removing one starts from the profile page and needs a sign-in within the last hour. Rate limit: 5 an hour per account.
- The first email goes to the current default address: **Approve this change** and **Not you?**. Nothing changes until it's approved. A removal applies on approval. An add or default change then sends a confirmation link to the new address, opened while signed in to the same account; the change applies then.
- Links are single use, stored as SHA-256 hashes in `email_changes` (migration 047), last 15 minutes each and are bound to the account, the address and the default at the time of the request. If the default changes in between, the change is void. Starting a new change cancels the pending one.
- The links open `/auth/email-change`, which posts to `/auth/email-change/confirm`, so link scanners can't use them. 30 posts an hour per IP.
- **Not you?** works for 24 hours: it cancels a pending change, or, if it already went through, says to contact us. Either way it stops every pending change on the account, signs the account out everywhere and logs `email_change_refused` and a security event; 3 in an hour send an alert.
- Lost access to the default address: no self-service path. The profile page says to contact us. Support opens **Admin → Accounts → Support** for the account, checks identity outside the site, and uses **Change the default email (lost mailbox)** with a note on how identity was checked (sign-in within the last hour). The confirmation link goes to the new address and opens without a session; the old address is told, loses its email sign-in, and every session on the account ends. The identity check note stays with the change, not in the events log. Support can also cancel a pending change there. Both are logged with the admin's email.
- Old `add_email` and `change_email` links still in an inbox are refused.
- All these emails use kind `account`, so they're never held by the daily budget.
