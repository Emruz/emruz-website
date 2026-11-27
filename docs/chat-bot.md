# Chat bot

The "Questions?" button on every page answers from FAQs and the text of the public pages. There is no AI model,
no outside service and no third-party domain: search is Postgres full-text search with a synonyms list.

## FAQs

- Code FAQs live in `content/faq/`, one Markdown file per FAQ (see `content/faq/_README.md` for the format).
- On the first chat request after a deploy changes them, the site syncs them to the `faqs` table by key:
  new keys are added, changed ones updated, and deleted files retire their FAQ.
- An FAQ an admin edited on the site is never overwritten by sync. A later code change is held as pending
  until an admin picks which version wins; the admin version stays live meanwhile.
- Each FAQ has an audience: `public`, `customer` (signed in), `partner`, `staff` or `admin`. The bot only
  answers from FAQs the visitor may see. Admins see all.

## Admin (/admin/faq)

- **Chat FAQs**: add, edit, retire and restore FAQs. Saving marks the FAQ admin-edited; code sync never
  overwrites it. A new FAQ made here is an admin FAQ.
- **Conflicts**: when a deploy changes the code version of an admin-edited FAQ (or deletes its file), the FAQ
  page shows both versions. "Keep my version" stops flagging that change; "Use the code version" makes the code
  version live and hands the FAQ back to code sync (for a deleted file, it retires the FAQ).
- **Review**: the last 30 days of unanswered, low-confidence (under 0.7) and low-rated questions, and
  conflicts. "Answer this" opens a new FAQ with the question filled in and marks the question done. An admin
  edit to an FAQ after a question was asked or rated drops it from the list.
- **Synonyms**: one line per word, `word: synonym, synonym`.
- **Export / Import**: the whole FAQ as one Markdown file; each FAQ follows a `<!-- faq -->` line in the
  same format as a file in `content/faq`. Import previews new and changed FAQs before applying; imported
  FAQs count as admin edits. To move an export into code, run `node scripts/faq-split.mjs <export.md>`,
  check the diff and commit.
- **Weekly digest**: `netlify/functions/chat-digest.mts` emails a summary on Mondays to **Chat digest to** on
  `/admin/settings` (or the security alert addresses, or `ADMIN_EMAILS`). Skipped in a quiet week.

## Page text

The pages in `src/app/sitemap.ts` are fetched from the site itself, a few at a time after chat requests,
whenever the build changes (`EMRUZ_BUILD_ID`, set in `next.config.ts`) or a page is a week old. Only the
text inside `<main>` is kept. Add a page to the sitemap to make it searchable.

## Answers

Each question word, expanded by `chat_synonyms`, is one search group. Confidence is mostly the share of
groups an FAQ or page matches. At 0.5 or more the bot answers; below that it says it isn't sure and offers
close matches and the contact page.

## Leads and call requests

When the bot has no answer, or an FAQ offers `request-call`, the visitor can leave their details or ask for a
call (preferred days and times in their own time zone). Nothing is sent to the team until they confirm by the
emailed link. Confirmed requests go to **Sales leads to** (services and all call requests) or **Support requests
to** (Motiv and kits support) on `/admin/settings`; "Something else" goes to **Contact form to**. All of them are
listed on `/admin/leads`. A hidden honeypot field and rate limits (per IP, per email and per visitor) stop spam;
there is no CAPTCHA.

## Logs and privacy

Each question, its answer, rating, clicks and accepted actions are logged in `chat_logs` and `chat_events`.
Logs link to the account when signed in and to the lead email once confirmed; a random browser ID
(`emruz_chat` cookie) links questions only with improvement consent. Logs and leads are kept 13 months
(unconfirmed leads 7 days) and are included in privacy exports and deletions.

## Limits

`/api/chat` takes same-origin requests only, 20 a minute and 300 a day per IP. Ratings and clicks: 60 a minute per IP.
Leads: 5 an hour per IP, 3 a day per email, 5 a day per visitor.

No environment variables are needed.
