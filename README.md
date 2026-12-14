This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

Fonts are self-hosted from `public/fonts` and declared in `src/app/globals.css`: Outfit for headings and Source Sans 3 for body text, both under the SIL Open Font License (license texts next to the files). Body text uses Source Sans 3 after `npm run ship` merges #161.

## Brand

The assistant name and the emruz.com brand come from Emruz/emruz-brand, a git submodule at `vendor/emruz-brand` read at build time by `src/lib/brand.ts`; never type them in `src`. After cloning run `git submodule update --init vendor/emruz-brand` (`npm run local` does it). CI warns and `npm run ship` stops when the pin is behind the newest emruz-brand release. How to bump the pin: `docs/brand.md` (#101, live after `npm run ship` merges the batch).

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Git hooks and review gate

After cloning, turn on the git hooks once: `scripts/install-hooks.sh`
(gitleaks on commit; no pushes to main). Feature branches can be force pushed after a rebase. Needs gitleaks: `brew install gitleaks`.

`npm run ship` needs a committed PR review record for the branch head (`LAUNCH/reviews/<branch>.md`, from repo-pr-review) with no Critical findings. Add `--review` to run the review in Claude Code first (`claude -p`, no interactive session). Rollbacks go through a revert branch and a pull request; direct pushes to main are blocked.

After opening the pull request, ship polls it every 15 seconds and prints the check progress. It merges when GitHub shows the pull request mergeable, stops on any failed check, and gives up after 30 minutes. `SHIP_CHECK_TIMEOUT` (seconds) and `SHIP_CHECK_INTERVAL` change these. Don't use Update branch on GitHub: rebase on main and run the review again.

## Product launches

Waiting lists, founder's offers, the Motiv Brain beta and updates: see `docs/launches.md` (needs `LAUNCH_TICK_SECRET`).

Emruz Suite (Motiv Pro, Motiv Brain and Kit Pass in one purchase, `/suite`): see `docs/suite.md` (#140, live after `npm run ship` merges the batch).

## Email and bot checks

Every email is logged by kind on `/admin/email`, low-priority email stops at the daily budget on `/admin/settings`, and public forms that send email (newsletter, waiting list, contact, privacy requests, email sign-in, chat leads) have a bot check with no outside service; failed checks are counted by reason on `/admin/email` (#158, live after the batch ships). The chat lead form takes one request per address a week and its confirmation is held by the budget (#160, live after `npm run ship` merges the batch). `/signin` offers Google and Microsoft only; the email link form shows on the local dev server or with `/signin?method=email` (#154). Adding, removing or changing the default email on an account needs approval from the current default address, and support changes it from **Admin → Accounts** when the mailbox is lost (#157, live after the batch ships). See `docs/email.md`.

## Site settings

Signed-in pages (#180, live after `npm run ship` merges the batch): `/profile` is about the person (name and photo, email addresses, sign-in methods, connected apps, export at `/profile/export`, delete at `/profile/delete`); `/account` is what they bought (Motiv Pro and Emruz Suite subscriptions with computers, kits, billing, finding a purchase made with another email). `/motiv/account` only redirects to `/account` for installed Motiv builds until Emruz/motiv#118 ships.

Public pages read settings, places sold, offers, updates and insights from snapshots in Netlify Blobs, and the launch job reads a flag there, so the database can sleep between visits (#179, live after `npm run ship` merges the batch). See `docs/database-sleep.md`.

Sales switches, lease length, seats, the kits release hold, contact and alert addresses and the idle sign-out period for admin, workbench and partner pages (#177, live after `npm run ship` merges the batch) are changed on `/admin/settings`, not in Netlify. See `docs/site-settings.md`. Motiv and kits prices are found in Stripe by lookup key, so there are no price settings (`docs/motiv-backend-setup.md`, `docs/emruz-kits-mcp.md`).

## SCF content

The "Questions?" chat bot (named from emruz-brand, see `docs/brand.md`) answers from the knowledge base in Emruz/emruz-kb and the text of the sitemap pages, with Postgres full-text search plus a small local model that matches by meaning (`npm run model:fetch` downloads it; the build does this first); no outside service. See `docs/chat-bot.md`. The knowledge base API for Motiv and Motiv Brain, signing and Ask Emruz are in `docs/kb-api.md`; set `KB_TOKEN`, `KB_SIGNING_KEY` and `KB_SIGNING_KID`. The chat is a portable module in `src/modules/chat` that other sites can embed; see `docs/chat-module.md` (`npm run chat:demo` to try the embed locally).

Legal pages: one privacy policy (`/privacy`), one license agreement (`/eula`) and one security and data page (`/security`), each with a section per product; the old `/motiv/privacy`, `/motiv/eula`, `/motiv/security` and `/kits/security` answer 308 to their section. See `docs/legal-pages.md` (#184, live after `npm run ship` merges the batch).

Obligation views use the Secure Controls Framework (CC BY-ND 4.0) unmodified. Refresh it with `python3 scripts/scf-import.py <workbook.xlsx>`; see `docs/scf.md`.

## Tests

Run every test file in `tests/` with `npm test`. It exits non-zero if any file fails. `npm run ship`, `npm run preview` and `npm run local` run it after lint (`npm run local -- --fast` skips it), and CI runs it on every pull request. New test files named `tests/*.test.mts` are picked up automatically.

## Releases and changelog

Releases are numbered vYY.MM.# (the first release of a month is .1), for example v26.12.2. package.json stores it as YY.M.# because npm versions can't have leading zeros; `scripts/release-name.sh` prints the padded name. On the feature branch, run `npm run bump` to set the next number, then add a `## vYY.MM.#` section to `CHANGELOG.md` with a line for each change. `npm run ship` stops if `CHANGELOG.md` has no section for the version in package.json.
