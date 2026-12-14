# Chat bot

The code is a portable module in `src/modules/chat` (#99); see `chat-module.md` for the host adapter and embedding on other sites.

The "Questions?" button on every page opens the chat, named from emruz-brand (`brand.md`). It answers from the knowledge base and the text of the public pages. There is no AI model,
no outside service and no third-party domain: search is Postgres full-text search with a synonyms list.

## Knowledge base

Since #98 the answers come from **Emruz/emruz-kb**, published as signed versions. The website keeps no copy
in code. See `docs/kb-api.md` for editing, publishing, rollback and the API the apps use.

- Each entry has an audience: `public`, `customer` (signed in), `partner`, `staff` or `admin`. The bot
  only answers from entries the visitor may see, and only entries for the `website` product.
- `/admin/faq` edits the emruz-kb draft, tries questions against the live version and the draft, and
  publishes versions. `/admin/faq/review` shows unanswered, low-confidence and low-rated questions per
  version, with what the live version and the draft answer now. "Answer this" opens a new entry with
  the question filled in.
- Synonyms are `synonyms.txt` in emruz-kb, edited on `/admin/faq/synonyms`.
- Export gives the live version (or `?version=draft`) as one Markdown file; import saves entries to the
  draft. `node scripts/faq-split.mjs <export.md> ../emruz-kb` writes an export into an emruz-kb checkout.
- Weekly digest: `netlify/functions/chat-digest.mts` emails a summary on Mondays to **Chat digest to** on
  `/admin/settings` (or the security alert addresses, or `ADMIN_EMAILS`), including Ask Emruz questions waiting.

## Page text

The pages in `src/app/sitemap.ts` are fetched from the site itself, a few at a time after chat requests,
whenever the build changes (`EMRUZ_BUILD_ID`, set in `next.config.ts`) or a page is a week old. Only the
text inside `<main>` is kept. Add a page to the sitemap to make it searchable.
A page meant to be reached only from an answer stays out of the sitemap, is `noindex` and is linked only
from its knowledge base entry's `source` (for example `/motiv/brain/restore`, #168, from `brain-restore-without-brain`).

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

The knowledge base needs `KB_TOKEN`, `KB_SIGNING_KEY` and `KB_SIGNING_KID` (see `docs/kb-api.md`).
