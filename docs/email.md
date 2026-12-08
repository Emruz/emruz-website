# Email the site sends (#149)

All email goes through Resend from `src/lib/server/email.ts`. The free plan allows 100 emails a day (UTC day) and 3,000 a month.

## Log and budget

- Every send is logged in `email_log` (migration 045): kind, a keyed hash of the address (HMAC-SHA-256 with a key derived from `LINK_SIGNING_SECRET`), status and time. No addresses are stored. Rows are deleted after 13 months by `purge-deleted`.
- `/admin/email` shows the last 14 days per UTC day and kind, and today's sends against the budget.
- **Daily email budget** on `/admin/settings` (default 80). Once today's sends reach it, low-priority kinds are held (not sent, logged as `held`): `newsletter-confirm`, `waitlist-confirm`, `chat`, `alert`, `notice`. Sign-in links, account, purchase and licence emails still go.
- Batches started by an admin (`sendEmailBatch`) are logged as `batch` and not held.
- Pass `kind` to `sendEmail` for new email. Without it the kind is `other`, which is never held.

## One confirmation a week

Newsletter and waiting list confirmations pass `oncePerDays: 7`. If that kind already went to that address in the last 7 days, nothing is sent (logged as `duplicate`). Sign-ups never confirmed are deleted after 7 days.

## Bot check on public forms

The newsletter (`/insights`), waiting list, contact and email sign-in forms include `<BotCheck />` and the server calls `passesBotCheck(form)`:

1. A hidden `website` field that people never see. Filled in means a bot.
2. A proof of work: on the first focus in the form, the browser fetches a challenge from `/api/bot-check` and finds the number that hashes to it (about 25,000 SHA-256 hashes, a second or two on a phone). Same scheme as ALTCHA, written in the site so nothing loads from another domain.
3. A minimum fill time of 2 seconds from the challenge, and a maximum age of 30 minutes.
4. Each answer works once.

The challenge is signed with a key derived from `LINK_SIGNING_SECRET`, so no new environment variable is needed. A form that fails gets the normal "check your email" answer and nothing is sent.

## Sign-in

- The header has no Sign in for signed-out visitors. Pages that need an account redirect to `/signin?next=...`.
- `/signin` shows Google and Microsoft. The email link form is folded under "Other ways to sign in", because each link costs a send.
- Links in invite and purchase emails, the Motiv thanks page, the beta reservation page and the kits MCP sign-in add `method=email`, which opens the email form. Email sign-in errors keep it open.
- At most 5 sign-in links a day to one address, and 20 an hour from one IP.
