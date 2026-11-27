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

## Page text

The pages in `src/app/sitemap.ts` are fetched from the site itself, a few at a time after chat requests,
whenever the build changes (`EMRUZ_BUILD_ID`, set in `next.config.ts`) or a page is a week old. Only the
text inside `<main>` is kept. Add a page to the sitemap to make it searchable.

## Answers

Each question word, expanded by `chat_synonyms`, is one search group. Confidence is mostly the share of
groups an FAQ or page matches. At 0.5 or more the bot answers; below that it says it isn't sure and offers
close matches and the contact page.

## Limits

`/api/chat` takes same-origin requests only, 20 a minute and 300 a day per IP.

No environment variables are needed.
