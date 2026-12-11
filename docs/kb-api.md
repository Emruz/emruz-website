# Knowledge base API and Ask Emruz

One knowledge base serves the website chat, Motiv and Motiv Brain (#98). The source of truth is
**Emruz/emruz-kb** (Markdown, versioned). The site publishes it as signed, versioned bundles.

## How content flows

1. **Edit.** Admins edit entries on `/admin/faq`. Saving commits the entry to the `drafts` branch of
   emruz-kb. Edit in emruz-kb on `drafts` too, never on `main`.
2. **Try.** `/admin/faq` asks the live version and the draft the same question, side by side.
3. **Publish.** *Publish version* merges `drafts` into `main`, tags the next version (`vYYYY.M.N`),
   creates the GitHub release, then reads it, signs the public entries and stores the version.
   A release made in GitHub is picked up within 15 minutes (or with *Check emruz-kb*).
   **Drafts catch-up (#163).** When that sync reads a release made outside the site (and on every
   *Check emruz-kb*), `drafts` is fast-forwarded to `main` if it has no commits of its own: a ref
   update without force, so it only moves when `drafts` is an ancestor of `main`. The draft is then
   read again and `/admin/faq` shows "The draft matches the live version." If `drafts` has commits
   `main` doesn't and `main` has moved on, `drafts` is left alone and `/admin/faq` warns "The draft
   is behind main and has its own changes. Publish or merge them first." Publishing merges them.
4. **Serve.** The chat answers from the newest version. **Hold the knowledge base at release** on
   `/admin/settings` serves an older one instead (rollback without a deploy).
5. **Review.** Each chat log records the version that answered. `/admin/faq/review` compares versions and
   shows what the live version and the draft answer now.

## emruz-kb layout

```
entries/<key>.md      one entry per file, same format as below (subfolders allowed)
synonyms.txt          word: synonym, synonym   (one line per word)
```

Entry frontmatter: `key`, `question`, `also` (other ways people ask it, up to 10, separated by ` | `),
`audience` (public, customer, partner, staff, admin), `source`, `tags`, `actions`, `featured`, `sort`,
`products` (website, motiv, motiv-brain; default website).
The body is the answer, Markdown, 800 characters at most. Check a checkout with
`npm run kb:check -- ../emruz-kb`.

Public product content only. Never customer data. Entries for staff, partners or admins are used by
the website chat for signed-in people and are **not** in the bundles the apps get.

## Environment

| Variable | Where | What |
|---|---|---|
| `KB_TOKEN` | Netlify (Production, secret, Functions) and `.env.local` | Fine-grained GitHub token, Contents read and write on Emruz/emruz-kb only. Rotate yearly. |
| `KB_SIGNING_KEY` | Netlify (Production, secret, Functions) and `.env.local` | Ed25519 private key, base64 PKCS8 DER. Backed up in the password manager. |
| `KB_SIGNING_KID` | Netlify (all) and `.env.local` | `kb-202611` |
| `KB_REPO` | optional | Defaults to `Emruz/emruz-kb`. |
| `KB_API_URL` | optional | Another GitHub API base, for GitHub Enterprise or tests. |

Without `KB_TOKEN` the admin pages can read but not edit or publish; the chat keeps answering from the
versions already stored. Without the signing key nothing can be published.

## Signing

Public key the apps pin (Ed25519, raw 32 bytes, base64url):

| kid | public key |
|---|---|
| `kb-202611` | `pSjqG5Cdpx7FjBm1KZmfxab4tygYIU_bj5x48_0TSUM` |

Bundles and change sets come in this envelope:

```json
{ "format": "emruz-kb-signed/1", "alg": "Ed25519", "kid": "kb-202611",
  "payload": "<base64url of the payload JSON>", "signature": "<base64url Ed25519 signature of the payload bytes>" }
```

An app: checks `format` and `alg`, looks up `kid` in its pinned keys (unknown kid: reject), verifies the
signature over the decoded payload bytes, and only then parses the payload. It never trusts
`/api/kb/v1/keys` instead of its pinned keys.

Rotating: make a new key with a new kid, add its public key to `KB_PUBLIC_KEYS` in
`src/modules/chat/kb-core.ts` and ship app releases that pin it, then switch `KB_SIGNING_KEY`/`KB_SIGNING_KID`.
Keep the old public key until no supported app needs it.

## API: /api/kb/v1

Public reads need no sign-in and send no cookies (CORS `*`). Rate limited per IP.

| Method and path | Returns |
|---|---|
| `GET /versions` | `{ current, versions: [{ version, published_at, commit, sha256, kid }] }`, newest first |
| `GET /api/kb/v1/bundle/{version}` or `/bundle/current` | Signed envelope; payload `emruz-kb-bundle/1`: `{ format, version, commit, published_at, entries[], synonyms[] }`. A numbered version is immutable (ETag, long cache). |
| `GET /changes?since={version}[&to={version}]` | Signed envelope; payload `emruz-kb-changes/1`: `{ from, to, changed[] (full entries), removed[] (keys), synonyms (list or null) }`. 404 if `since` is unknown: fetch the full bundle. |
| `GET /keys` | The pinned public keys, for checking only |
| `GET /search?q=` | Answer from the current version, public entries only (what a visitor sees) |
| `POST /ask` | Ask Emruz (below) |

Each entry in a bundle may carry `also`, a list of other ways people ask it (#100). It is left out when
empty, so older bundles and entries without it look the same; apps should match it like `question` and
ignore it if they don't use it.

Apps sync by calling `/versions`, then `/changes?since=<their version>` (or the full bundle), verify, cache,
and answer locally. They never send questions to Emruz on their own.

## Ask Emruz: POST /api/kb/v1/ask

A question the user chose to send. The app shows exactly the JSON below before sending.

Sign-in: an Emruz OAuth access token with the `support:ask` scope (`Authorization: Bearer ...`), from the
site's OAuth server (the one the kits use: dynamic registration, PKCE, `scope=support:ask`). The website
itself uses the signed-in session instead. Tokens for `kits:read` only are refused (403 `insufficient_scope`),
and `support:ask` tokens cannot read the kits.

```json
{ "app": "motiv", "app_version": "1.4.2", "kb_version": "v2026.11.3",
  "question": "Recording stops after an hour.", "details": { "os": "macOS 15.2" }, "approved": true }
```

- `approved` must be `true`. Unknown fields are refused, so nothing is stored that the user didn't see.
- `details`: up to 10 short text values with lowercase names.
- Limits: 5 an hour and 20 a day per account, 20 an hour per IP; bodies over 16 KB are refused.
- Reply `201 { id, received_at, retention_months: 13 }`. The question is emailed to **Support requests to**
  (`/admin/settings`) with reply-to set to the user, listed on `/admin/ask`, kept 13 months, and included
  in privacy exports and deletions.
