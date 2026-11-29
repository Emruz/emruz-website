# PR review: feature/105-chat-operator

Commit: a49de91d63ea78ced16bfe4e665e9aed59eda59b
Base: d8f96327c42dc0f2f290efcd0ef242baf5ae35ad
Date: 2026-11-28
Critical: 0
High: 0
Medium: 6
Low: 22

<!-- The lines above are parsed by scripts/ship-gate.sh and the pr-review-record Action. Keep them exact. -->

## Scope
- Update 2026-11-28 for a49de91d63ea: since the full review of 870cf26, the only code change is `tests/kb.test.mts` line 90, which generates a 2048-bit RSA key instead of 1024-bit in the test that checks non-Ed25519 signing keys are rejected (CodeQL flagged the 1024-bit key). Test-only; no site code changed. Reviewed directly, not by lane agents (the full re-run stopped at a usage limit). Earlier findings carried over unchanged.
- The branch has 31 commits not on main (#93 to #105: chat bot, logging, leads, FAQ admin, knowledge base API, chat module and embed, organizations, customer admin, site/bot/route settings, meaning matching, operator page, ship script tweaks). All were reviewed together against the merge-base with origin/main. This replaces the earlier record for e0ea159. Since then the code changes are `scripts/ship.sh` (no pager, Edit allowed, fail when the review commits nothing), a semgrep suppression comment in `src/modules/chat/ui/EmbedFrame.tsx`, and a test.
- Files reviewed: 167, lines changed: +12388/-50 (lockfiles and LAUNCH/ excluded).
- Skipped: package-lock.json and models/model.lock.json (lockfiles), LAUNCH/. Docs, CHANGELOG.md, README.md, tests and fixtures were not review targets. Lanes could read them to follow behaviour.
- The diff is over 1,500 changed lines, so the logic and edge-case lanes each ran as two agents by area. Area A: src/modules/chat, src/lib/server/chat-host.ts, netlify/ (functions, migrations 031-041), scripts/, netlify.toml, package.json, tsconfig.json. Area B: src/app, src/components, src/proxy.ts, oauth-core.ts, settings-core.ts, src/lib/privacy, next.config.ts. The injection lane covered the whole diff. The sensitive-path lane read every marked file in full.
- Lanes: logic, injection and data access, edge cases and performance, sensitive paths. Isolated: partly. Six read-only agents ran, and none saw another lane's results. The verifier got only the finding text. The area B logic agent read the previous review record (LAUNCH/reviews/) on its own initiative. It marked four of its five findings as already recorded, so that lane was not independent of the earlier review. Several agents had some Bash commands refused and read files at head instead (the tree was clean at head). No tests were run.
- Sensitive paths touched:
  - Auth: src/proxy.ts, src/app/api/me/route.ts, src/app/api/mcp/route.ts, src/lib/server/kits/oauth-core.ts (support:ask scope), src/app/oauth/authorize/page.tsx and Consent.tsx, src/app/chat-admin/member.ts, actions.ts, settings-actions.ts, invite/[token]/page.tsx, [org]/layout.tsx, [org]/leads/export/route.ts, src/app/admin/chat/actions.ts, page.tsx and [org]/page.tsx, src/app/admin/faq/actions.ts and export/route.ts, src/app/admin/ask/actions.ts, src/app/admin/settings/actions.ts, src/app/chat/confirm/actions.ts, src/lib/server/chat-host.ts, src/modules/chat/host.ts, operator.ts, operator-core.ts, org-admin.ts, kb-api.ts, handlers/kb.ts, handlers/embed.ts, handlers/chat.ts.
  - Data deletion: netlify/functions/purge-deleted.mts, migrations 031-041, src/lib/privacy/data.ts, src/modules/chat/log.ts, leads.ts, org-admin.ts, org-settings.ts, admin.ts, kb-store.ts, kb-db.ts.
  - Payments: none.

## Findings
| ID | Sev | Title | Location | Fix |
|---|---|---|---|---|
| logicA-1 | Medium | A weak meaning-match "none" in a bot's first knowledge base stops the search of the rest | src/modules/chat/bot-answers.ts:45 | Carry an `ambiguous` flag on none answers; stop early only on it |
| logicA-2 | Medium | A clicked suggestion from a later knowledge base can get another entry's answer | src/modules/chat/bot-answers.ts:36-43 | Look up the key in every KB before searching; carry kb id with suggestions |
| logicA-3 | Medium | A lead confirmed after its org is suspended or site turned off is emailed to Emruz | src/modules/chat/leads.ts:88-89 | Read lead_to without active filters, or leave un-notified |
| edgeA-1 | Medium | First question on a new version embeds every entry and writes one UPDATE per entry in the visitor's request; no single-flight | src/modules/chat/meaning-store.ts:32-60 | Share one in-flight load; batch UPDATE; precompute at ingest/publish |
| edgeB-1 | Medium | Admin KB review page runs ~200 concurrent ask() calls per load | src/app/admin/faq/review/page.tsx:73-83 | Compute on demand per row, or cap and limit concurrency |
| edgeB-2 | Medium | Failed owner invite email leaves a new org with no owner and no resend | src/modules/chat/operator.ts:120-135; src/app/admin/chat/actions.ts:32-39 | Send inside the transaction; catch in the action |
| logicA-4 | Low | Last-owner check is read-then-write with no lock; accepting an invite can demote an owner | src/modules/chat/org-admin.ts:406-409, 417-420, 444-445 | Lock owner rows; never downgrade on accept |
| logicA-5 | Low | Customer lead email links to Emruz /admin/leads | src/modules/chat/leads.ts:93 | Link to /chat-admin/<org>/leads for non-host leads |
| logicA-6 | Low | Embedded customer chats offer "Motiv support" / "Kits support" topics | src/modules/chat/ui/ChatLeadForm.tsx:13-18 | Hide or generalise topics when embedded |
| logicA-7 | Low | Fallback bot comes from an unordered query; route tester ignores that fallback | src/modules/chat/bots.ts:56-66; org-settings.ts:215-218 | ORDER BY; same fallback in whichBot |
| logicB-2 | Low | Operator create/suspend/resume history drops out after 60 newer chat events | src/app/admin/chat/[org]/page.tsx:36, 40 | Separate query by operator kinds |
| logicB-4 | Low | Privacy export and erase skip chat_members and chat_invites; invites never purged | src/lib/privacy/data.ts:151-169, 216-220; netlify/functions/purge-deleted.mts | Export and erase invites and memberships; purge old invites |
| logicB-5 | Low | Owner people actions throw a DB error on a non-UUID id | src/app/chat-admin/actions.ts:204, 212, 220 | isUuid check |
| edgeA-2 | Low | A runtime error on the meaning path returns 500 instead of the word answer | src/modules/chat/answers.ts:106-116; kb-db.ts:158-162 | try/catch in withMeaning, return words |
| edgeA-3 | Low | Site cache stores every valid-format key (nulls too) with no eviction; chatGet unrate-limited | src/modules/chat/sites.ts:41-52; handlers/chat.ts:57-63, 86-94 | Don't cache nulls or cap; rate-limit chatGet; limit before context |
| edgeA-6 | Low | FAQ import makes up to 2,000 serial GitHub calls; partial failure skips refreshDraft | src/modules/chat/admin.ts:105-119 | One Git Data API commit, or cap and catch |
| edgeA-7 | Low | One failed digest fetch stops the remaining digests; no timeout | netlify/functions/chat-digest.mts:12-24, 51, 100 | try/catch and AbortSignal.timeout in send() |
| edgeA-9 | Low | orgMembers makes one accountEmail query per member | src/modules/chat/org-admin.ts:350-354 | Join accounts |
| edgeA-10 | Low | Published versions' vectors cached forever | src/modules/chat/meaning-store.ts:28-35, 58 | Cap the Map or key by KB |
| edgeA-11 | Low | Each meaning-mode question reads all visible keys of the version | src/modules/chat/answers.ts:109-114 | Cache the allowed set per version and audiences |
| edgeA-12 | Low | Build-time model download has no timeout | scripts/model-fetch.mjs:30 | AbortSignal.timeout |
| edgeB-3 | Low | Customer chat admin shows raw error text; re-invite revokes the working link before sending | src/app/chat-admin/actions.ts:33, 191-197; settings-actions.ts:12; org-admin.ts:373-379 | Fixed message; send inside the transaction |
| edgeB-4 | Low | orgKb loads every KB (~3 queries each) to find one; layout repeats member() | src/app/chat-admin/member.ts:30; org-admin.ts:94-108; [org]/layout.tsx:8 | Single-KB query; cache member() |
| edgeB-5 | Low | Org review page renders every entry option in each of up to 50 selects | src/app/chat-admin/[org]/review/page.tsx:18, 51-54 | Shared datalist or render on expand |
| edgeB-6 | Low | Operator org page filters events on detail->>'org' with no index | src/app/admin/chat/[org]/page.tsx:36 | Expression index |
| edgeB-7 | Low | /api/me adds a serial chat query; a chat error shows the user as signed out | src/app/api/me/route.ts:17 | `select 1 ... limit 1`, in parallel, `.catch(() => false)` |
| edgeB-8 | Low | Error in the mark-reviewed step after a saved entry shows an error page | src/app/chat-admin/actions.ts:91-92; src/app/admin/faq/actions.ts:85-86 | try/catch the mark step |
| sens-6 | Low | Operator create/suspend/resume events purged after 13 months | netlify/functions/purge-deleted.mts:37-38 | Add operator kinds to the exclusion list |

### logicA-1 A weak meaning-match "none" stops the bot's search
- Problem: askBot returns at the first knowledge base when a "none" answer has confidence >= ANSWER_AT (0.5), which is meant only for word ties. withMeaning sets a non-tied "none" confidence to the top similarity. A score of 0.5 to 0.62 with a small gap fails decide's thresholds but still stops askBot, so later knowledge bases are never asked. This affects every bot with two or more knowledge bases.
- Evidence: bot-answers.ts:45; meaning-store.ts:110; meaning-core.ts:64, 70-74; core.ts:315.
- Fix: carry `ambiguous` on none answers (from chooseAnswer and decide) and stop early only on it.
- Verifier: confirmed.

### logicA-2 A suggestion click can get the wrong entry
- Problem: inside one loop, askBot looks up the clicked key in a knowledge base, then searches that knowledge base, before trying the next. Knowledge base 1's search result can win over knowledge base 2's exact key. Keys are unique only within a knowledge base, so a same-named key in knowledge base 1 returns the wrong entry. Related lists are de-duplicated by key alone.
- Evidence: bot-answers.ts:36-43, 48, 64; primary key (kb, version, key).
- Fix: look up the key in every knowledge base before searching any. Have suggestions carry the kb id.
- Verifier: confirmed.

### logicA-3 Leads from a suspended customer go to Emruz
- Problem: notifyTeam uses getSite, which returns null for a suspended org or an inactive site. A customer visitor's lead filed before a suspension and confirmed within the 7-day window goes to settings.contactTo. The customer's personal data then reaches Emruz's inbox. Merges edgeA-4, sens-3 and inj-3.
- Evidence: leads.ts:88-89; sites.ts:50.
- Fix: read lead_to from chat_sites by key without the active filters, or leave the lead un-notified.
- Verifier: confirmed.

### edgeA-1 Embedding work runs inside the visitor's request
- Problem: load() embeds every entry with no stored vectors and runs one UPDATE per entry, in the chat request. Nothing makes concurrent requests share the work, so concurrent first questions repeat it.
- Evidence: meaning-store.ts:42-55.
- Fix: share one in-flight promise per id, batch the UPDATE, or compute vectors at ingest and publish.
- Verifier: lowered from High to Medium. Vectors are stored and copied on DB publishes (kb-db.ts:62-63, 101-102), so the cost is paid once per new emruz-kb version. It breaks repeatedly only if one full embed exceeds the function timeout.

### edgeB-1 KB review page does up to 200 ask() calls per load
- Problem: up to 50 unanswered and 50 low-confidence questions, each asked against live and draft in one nested Promise.all. Each ask runs several queries and may embed the question.
- Evidence: src/app/admin/faq/review/page.tsx:73-83; admin.ts:163, 171.
- Fix: compute on demand per row (TryBox), or cap rows and limit concurrency.
- Verifier: lowered from High to Medium. The page is admin-only. db.ts uses max: 5, so queries queue rather than exhaust the pool. The effect is a slow page or a timeout.

### edgeB-2 A failed owner invite email strands a new organization
- Problem: createOrg commits the org and the owner invite (token stored only as a hash), then calls sendEmail, which can throw. createOrgAction has no try. A retry says "That key is taken". The operator page has no resend, and only members can invite. Merges edgeA-5.
- Evidence: operator.ts:120-129; email.ts:10, 27; admin/chat/actions.ts:35; admin/chat/[org]/page.tsx:142-148.
- Fix: send inside the db().begin callback after the inserts, and catch in the action.
- Verifier: confirmed.

### Remaining Low findings
Each is summarized in the table. The verifier confirmed each one at the location given. Notes:
- logicA-4 merges edgeA-8, sens-1, sens-2 and inj-1. sens-1 was filed as Medium and set to Low, because only an owner can issue the invite.
- logicB-4 merges sens-4. sens-4 adds that purge-deleted never removes chat_invites.
- logicB-5 merges sens-5 and inj-2.
- edgeA-2 was lowered from Medium. A model-load failure is already caught (meaning.ts:38-41), so only runtime inference errors remain.
- edgeA-3 was lowered from Medium. Cache entries are small and function instances are short-lived.
- edgeA-6 was lowered from Medium. It is admin-only, and re-running the import recovers.
- edgeA-9: its orgKbs part duplicates edgeB-4. It is kept for orgMembers only.
- edgeB-3 was lowered from Medium. The audience is the org's own owners, and they can retry the invite.

## Checked, no finding
- src/proxy.ts:31-40, next.config.ts:47-55: `frame-ancestors *` and the X-Frame-Options exemption apply only to exactly /chat/embed. x-chat-embed is removed on every other proxied request.
- src/app/api/mcp/route.ts:29-30, src/lib/server/kits/oauth-core.ts:19-27, 261-264, 361: unknown scopes are rejected and refresh keeps the grant's scope. A support:ask-only token can't use the kits MCP.
- src/app/oauth/authorize/page.tsx:65, Consent.tsx: the scopes shown come from checkAuthorize. The consent route runs checkAuthorize again before approving.
- src/app/api/me/route.ts:17: isChatMember covers only the caller and is false while impersonating.
- src/app/chat-admin/member.ts:16-33: sign-in required, impersonation refused, org key checked, membership via orgContext, owner gate, suspended orgs read-only, recent sign-in for writes. KBs are resolved only within the caller's org.
- src/app/chat-admin/actions.ts, settings-actions.ts: every changing action goes through member/memberKb with write, plus owner for people and settings. acceptInviteAction needs a recent sign-in, refuses impersonation and matches verified emails only. Route rows are capped at 60.
- src/app/chat-admin/invite/[token]/page.tsx: signed-in only. The token hash must match an open invite in an active org, and emails are compared in lowercase.
- src/app/chat-admin/[org]/leads/export/route.ts: membership, no impersonation, org key checked, step-up before personal data. Capped at 10,000 rows.
- src/app/admin/chat/actions.ts, operator.ts:100-137, operator-core.ts: admin only, no impersonation, recent sign-in. The host org can't be suspended, toggles are idempotent and audited, and caches are cleared.
- src/app/admin/faq/actions.ts, export/route.ts, admin/ask/actions.ts, admin/settings/actions.ts:24-37: admin plus recent sign-in. The ask id is UUID-checked, and kb_hold must be a signed stored version.
- src/modules/chat/org-admin.ts, org-settings.ts: queries are parameterized and scoped to ctx.org or an org-scoped KB id, with writable() and ownerOnly() on writes. Bots may use only their own org's KBs, routes only their own org's active bots. Route replacement runs in a transaction that locks the site row.
- src/modules/chat/kb-db.ts:52-118, 165-201: ensureDraft is idempotent and publishDb is serialized with `for update`. holdDb accepts only published versions. to_tsquery input is reduced to [a-z0-9] words.
- src/modules/chat/handlers/kb.ts:100-170, kb-api.ts: the bearer token needs support:ask and an active grant; the session path is same-origin. Body caps and rate limits apply. CORS `*` is limited to public reads.
- src/modules/chat/handlers/chat.ts, host.ts:83-87: same origin and a known site are required, with body and query caps and rate limits. The eval header works only outside production. A failed log write still returns the answer.
- src/modules/chat/handlers/embed.ts, ui/EmbedFrame.tsx:19-36: postMessage source and origin are checked both ways. The `*` ready message carries only the public site key.
- src/modules/chat/embed-core.ts, sites.ts:44-74: visitor tokens are capped and checked. Suspended orgs and inactive sites resolve to null. Customer visitors are always public.
- src/modules/chat/routing.ts, settings-core.ts: glob matching is a DP with no regex and input lengths are capped. `..` and `//` paths are rejected. Origins must be exact https (http only for localhost).
- src/modules/chat/ui/ChatWidget.tsx: answer HTML comes from renderMarkdown with sanitize-html (http/https/mailto only). Network and 429 errors show plain messages.
- src/modules/chat/kb-github.ts, tar.ts: the repo name is checked and paths are encoded. GitHub calls time out after 15s. The tarball is capped, and `..`, absolute paths and links are rejected.
- src/modules/chat/pages.ts: sitemap fetches go only to siteUrl() paths, with an 8s timeout and a claim row with expiry.
- src/modules/chat/leads.ts:11-77, core.ts:575-610: rate limits run before the insert. Confirmation is single-use through an atomic update. Lead slots are validated and capped.
- netlify/functions/purge-deleted.mts: chat deletes are time-bounded. chat_events cascade and chat_leads.log_id is set to null.
- netlify/functions/chat-digest.mts:27-53: each customer digest is scoped to its org and sent only to that org's owners (capped at 20).
- Migrations 031-041: all additive. Cascades follow org and KB. chat_members cascades on account delete.
- src/lib/privacy/data.ts:151-169: the chat erase order is FK-safe, and the scope is the account id or its verified emails.
- scripts/chat-demo.mjs:20-24 refuses a non-local database. scripts/model-fetch.mjs checks downloads against the SHA-256 lock. scripts/ship.sh: the change only adds --no-pager, allows Edit, and fails when the review makes no commit.
- src/components/SaveBar.tsx: the new props are optional.

## Dropped
- logicB-1 (routes page clears an inactive default bot): already handled. org-settings.ts:147-152 refuses to turn off a bot that is a site's default or used by a route.
- logicB-3 (client-sent x-chat-embed on prefetch requests): only the requester's own response is affected. A browser can't be made to send the headers cross-origin without a preflight.
- Merged as duplicates (11): edgeA-4, sens-3, inj-3 into logicA-3. edgeA-5 into edgeB-2. edgeA-8, sens-1, sens-2, inj-1 into logicA-4. sens-4 into logicB-4. sens-5, inj-2 into logicB-5.

## Not reviewed
- Runtime behaviour: no tests, app or meaning model were run. The races (logicA-4) and model runtime failures (edgeA-2) were read from code, not reproduced.
- Netlify function time limits, Postgres pool size and GitHub rate limits, which decide how bad edgeA-1, edgeA-6 and edgeB-1 are in production.
- Some low-risk UI pages in area B were only skimmed.
- Docs, tests, fixtures, CHANGELOG.md, README.md, lockfiles and LAUNCH/.
- LAUNCH/changelog.md was not updated, because the owner asked for the record to be committed alone.
