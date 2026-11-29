# PR review: feature/105-chat-operator

Commit: e0ea159bcb5f43a33ecc729910221b58f67039cb
Base: d8f96327c42dc0f2f290efcd0ef242baf5ae35ad
Date: 2026-11-28
Critical: 0
High: 0
Medium: 8
Low: 25

<!-- The lines above are parsed by scripts/ship-gate.sh and the pr-review-record Action. Keep them exact. -->

## Scope
- The branch carries 28 commits not on main (#93 to #105: chat bot, logging, leads, FAQ admin, knowledge base API, chat module and embed, organizations, customer admin, site/bot/route settings, meaning matching, operator page). All are reviewed together against the merge-base with origin/main.
- Files reviewed: 165, lines changed: +12376/-48 (lockfiles excluded).
- Skipped: package-lock.json and models/model.lock.json (lockfiles), LAUNCH/. Docs, CHANGELOG.md, README.md, tests and test fixtures were not given to any lane as review targets (lanes could read them to follow behaviour).
- Over 1,500 changed lines, so the logic and edge-case lanes were each split into two agents by area: (A) src/modules/chat, src/lib/server/chat-host.ts, netlify/functions, migrations 031-041, scripts; (B) src/app, src/components, src/proxy.ts, oauth-core.ts, settings-core.ts, src/lib/privacy, next.config.ts. The injection and sensitive-path lanes each covered the whole diff.
- Lanes: logic, injection and data access, edge cases and performance, sensitive paths. Isolated: yes. Six read-only agents; no lane saw another's results or a previous record; the verifier got only the finding text. The injection and sensitive-path agents could not run `git diff` (Bash denied) and read the files at head instead; the working tree was clean at head. No tests were run.
- Sensitive paths touched:
  - Auth: src/proxy.ts (frame-ancestors for /chat/embed), src/app/api/me/route.ts, src/app/api/mcp/route.ts, src/lib/server/kits/oauth-core.ts (new support:ask scope), src/app/oauth/authorize/page.tsx and Consent.tsx, src/app/chat-admin/member.ts, src/app/chat-admin/actions.ts, src/app/chat-admin/settings-actions.ts, src/app/chat-admin/invite/[token]/page.tsx, src/app/chat-admin/[org]/layout.tsx, src/app/chat-admin/[org]/leads/export/route.ts, src/app/admin/chat/actions.ts, page.tsx and [org]/page.tsx, src/app/admin/faq/actions.ts and export/route.ts, src/app/admin/ask/actions.ts, src/app/admin/settings/actions.ts, src/app/chat/confirm/actions.ts, src/lib/server/chat-host.ts, src/modules/chat/host.ts, operator.ts, operator-core.ts, org-admin.ts, kb-api.ts, handlers/kb.ts, handlers/embed.ts, handlers/chat.ts.
  - Data deletion: netlify/functions/purge-deleted.mts (chat logs, leads, Ask Emruz retention), migrations 031-041, src/lib/privacy/data.ts (chat erase), src/modules/chat/log.ts, leads.ts, org-admin.ts, org-settings.ts, admin.ts, kb-store.ts, kb-db.ts.
  - Payments: none.

## Findings
| ID | Sev | Title | Location | Fix |
|---|---|---|---|---|
| logicA-1 | Medium | A synonyms-only change can never be published | src/modules/chat/org-admin.ts:202 | Count a synonyms difference in draftChangeCount/orgKbs |
| logicA-2 | Medium | With meaning matching on, a weak match in a bot's first knowledge base stops the search of the rest | src/modules/chat/bot-answers.ts:45 | Mark ties with `ambiguous` and stop early only on that |
| logicA-6 | Medium | A model error while embedding fails every chat question (500) instead of falling back to word matching | src/modules/chat/meaning.ts:53-56, meaning-store.ts:86 | try/catch in withMeaning, return the word answer |
| edgeA-2 | Medium | First question on a new version embeds every entry and writes rows one at a time inside the visitor's request; concurrent requests repeat it | src/modules/chat/meaning-store.ts:42-55 | Single-flight per version, one batched UPDATE, or precompute after publish |
| edgeA-3 | Medium | Two draft refreshes at once fail with a primary-key violation after a save that already reached GitHub | src/modules/chat/kb-store.ts:51-55 | Advisory xact lock per version, or upsert kb_versions |
| edgeA-4 | Medium | FAQ import makes 2 sequential GitHub calls per FAQ (up to 1,000, unchanged included) in one server action | src/modules/chat/admin.ts:105-118 | Pass only add+change; one Git Data API commit, or cap batch |
| edgeA-5 | Medium | If the owner invite email fails, the new organization has no owner and no recovery | src/modules/chat/operator.ts:120-135 | Send inside the transaction (roll back on failure), or catch and add resend |
| edgeB-1 | Medium | KB review page runs ask() twice for up to 100 questions, all at once, on every load | src/app/admin/faq/review/page.tsx:73-83 | Compute on request, or words-only with small batches and lower limit |
| logicA-3 | Low | Accepting an invite can demote an existing owner, even the only one | src/modules/chat/org-admin.ts:444-445 | Never downgrade an owner in the upsert |
| logicA-4 | Low | Last-owner check is read then write with no lock | src/modules/chat/org-admin.ts:406-409, 417-420 | Check and write in one statement or locked transaction |
| logicA-5 | Low | A lead confirmed after its org is suspended or site turned off is emailed to Emruz | src/modules/chat/leads.ts:88-89 | Read lead_to without active filters, or skip notify |
| logicA-7 | Low | Digest "rated mostly not helpful" count includes answers with no entry | netlify/functions/chat-digest.mts:36-37, 79-81 | Add `faq_key is not null` |
| logicB-1 | Low | Operator created/suspended/resumed history drops out after 60 newer chat events | src/app/admin/chat/[org]/page.tsx:36, 40 | Separate history query by kind |
| logicB-2 | Low | Invitation acceptance shows as "visitor" in operator Recent activity | src/app/admin/chat/[org]/page.tsx:177 | Log an actor for chat_invite_accepted |
| logicB-3 | Low | x-chat-embed request header survives on requests the proxy matcher skips | src/proxy.ts:39-40, 47-50; src/app/layout.tsx:66 | Don't trust a client-sendable header, or drop the `missing` clause for the embed |
| logicB-4 | Low | Privacy export and erase leave out chat_members and chat_invites | src/lib/privacy/data.ts:151-169 | Export members and invites; erase invites |
| logicB-5 | Low | Invite to a suspended organization is shown as expired or withdrawn | src/modules/chat/org-admin.ts:429; src/app/chat-admin/invite/[token]/page.tsx:14-23 | Return active flag, show suspended notice |
| inj-1 | Low | A lead can be linked to a chat log from another organization's site | src/modules/chat/leads.ts:26-28 | Filter the log lookup by site |
| inj-2 | Low | Ratings and click events can be written to any organization's log row by id | src/modules/chat/log.ts:56-65; handlers/chat.ts:121-129 | Add site filter |
| inj-3 | Low | Owner people actions throw a database error on a non-UUID id | src/app/chat-admin/actions.ts:204, 212, 220 | isUuid check |
| inj-4 | Low | Digest logs visitor questions and owner emails when RESEND_API_KEY is missing | netlify/functions/chat-digest.mts:13-16 | Log only count and subject |
| edgeA-6 | Low | Meaning fingerprint cache keeps every published version forever | src/modules/chat/meaning-store.ts:28-35, 58 | LRU cap or latest per KB; Float32Array |
| edgeA-7 | Low | ingest inserts kb_entries one row per round trip, also from after() on chat requests | src/modules/chat/kb-store.ts:56-60 | Multi-row insert |
| edgeA-10 | Low | Weekly digest handles customer orgs first, sequentially, with no fetch timeout | netlify/functions/chat-digest.mts:18, 27-52, 62 | Host digest first; AbortSignal timeout |
| edgeA-12 | Low | Default bot picked nondeterministically when a site has no default | src/modules/chat/bots.ts:56-60, 66 | ORDER BY |
| edgeA-13 | Low | Org KB pages do ~3 queries per KB; orgKb loads all KBs to find one; accountEmail per member | src/modules/chat/org-admin.ts:94-109, 350-353; src/app/chat-admin/member.ts:28-33 | Single-KB query; join accounts; cache orgContext |
| edgeB-2 | Low | Operator org page filters events on `detail->>'org'` with no index | src/app/admin/chat/[org]/page.tsx:36 | Expression index on events |
| edgeB-5 | Low | Customer chat admin actions show raw exception messages (email provider body, constraint names) | src/app/chat-admin/actions.ts:33, 192-197; settings-actions.ts | Log server-side, show fixed message |
| edgeB-6 | Low | Org review page renders every entry option inside each of up to 50 selects | src/app/chat-admin/[org]/review/page.tsx:18, 51-53 | Shared datalist or load on expand |
| edgeB-8 | Low | Import file over 1 MB is silently ignored | src/app/admin/faq/import/ImportForm.tsx:48 | Show an error |
| sens-1 | Low | Removing an owner leaves invitations they sent working | src/modules/chat/org-admin.ts:414-422 | Revoke the removed member's open invites |
| sens-6 | Low | Operator create/suspend/resume history is purged after 13 months and erased with the admin's privacy data | netlify/functions/purge-deleted.mts; src/modules/chat/operator.ts:37-38; src/lib/privacy/data.ts:148 | Exempt operator kinds; log with accountId null |
| sens-7 | Low | chat_invites and review-done marks keep emails and visitor text forever, outside export and erase | netlify/functions/purge-deleted.mts; src/lib/privacy/data.ts:151-169; migrations 034, 039 | Add retention deletes; cover in privacy |

### logicA-1 A synonyms-only change can never be published
- Problem: publishOrgKb throws "Nothing to publish: the draft is the same as the live version." when draftChanges is 0 and a live version exists. draftChangeCount compares only chat_kb_entries columns, so a draft whose only change is synonyms counts as unchanged. The Publish button is also disabled, while the synonyms page says "Saves to the draft. Publish to make it live."
- Evidence: org-admin.ts:202 `if (!kb.draftChanges && kb.live) throw ...`; org-admin.ts:80-92 selects only key, question, also, answer, source_path, tags, featured, sort; kb-db.ts:82-87 saveDbSynonyms writes only chat_kb_versions.synonyms; chat-admin/[org]/kb/[kb]/page.tsx:38.
- Fix: count a synonyms difference between the draft and live chat_kb_versions rows as a change.
- Verifier: confirmed.

### logicA-2 A weak meaning match in a bot's first knowledge base stops the search
- Problem: askBot returns early when a knowledge base answers 'none' with confidence >= ANSWER_AT (0.5), on the assumption that this only happens on a word tie. withMeaning returns 'none' with the top meaning similarity as confidence, which can be 0.5 to 0.62 with no ambiguity, so the bot's later knowledge bases are never asked even when one has an exact answer. Affects every bot with more than one knowledge base when the model files are present.
- Evidence: bot-answers.ts:45; meaning-store.ts:110 `return { answer: { kind: 'none', confidence: ... sem[0]?.sim ... } }`; meaning-core.ts:70-74 ambiguous only at top.sim >= 0.62; core.ts:315 ANSWER_AT.
- Fix: carry an explicit `ambiguous` flag on 'none' answers (from chooseAnswer's tie and decide's ambiguous) and stop early only on it.
- Verifier: confirmed.

### logicA-6 Embedding errors fail every chat question
- Problem: meaning.ts catches only a failed model load. A runtime error in embed() propagates through questionVector, withMeaning, ask/askDb and askBot to chatPost's catch, which returns 500; the word answer already computed is thrown away. kbSearchGet (handlers/kb.ts:75) has no try at all. Merges edgeA-1.
- Evidence: meaning.ts:38 `.catch` on the load only; meaning.ts:54 `await ex(...)` uncaught; meaning-store.ts:86; handlers/chat.ts:114-116.
- Fix: wrap withMeaning's body in try/catch, log, and return the word answer.
- Verifier: confirmed (whether the runtime actually throws after a good load was not tested).

### edgeA-2 First question on a new version does all the embedding in the request
- Problem: after ingest or a draft edit, load() embeds every entry missing fingerprints (2 to 12 texts each) and runs one UPDATE per entry, inside the visitor's chat request. No single-flight, so concurrent first requests repeat the work. Risk of function timeouts on the chat path right after each publish.
- Evidence: meaning-store.ts:42-55 `const vecs = await embed(texts.flat()); ... for (...) { await sql\`update kb_entries set vecs = ...\` }`.
- Fix: share one promise per version, write vecs in one statement, ideally precompute after publish or ingest.
- Verifier: confirmed.

### edgeA-3 Concurrent draft refreshes fail with a primary-key violation
- Problem: ingest deletes then inserts the kb_versions row in a READ COMMITTED transaction. Two refreshes at once (a save racing kbStatus in another tab, or two instances syncing) make the second insert violate kb_versions_pkey. saveEntry has already committed to GitHub, so the admin sees an error for a save that worked, and the draft copy can stay stale.
- Evidence: kb-store.ts:51-55; admin.ts:81-83.
- Fix: `pg_advisory_xact_lock(hashtext('kb:' || version))` at the start, or upsert kb_versions and delete entries explicitly.
- Verifier: confirmed.

### edgeA-4 FAQ import is up to 2,000 sequential GitHub calls in one action
- Problem: importEntries gets every parsed FAQ (up to MAX_IMPORT_FAQS = 1000), not only added or changed ones, and putFile does a GET plus a PUT for each, one after another. Large imports pass the function time limit and GitHub's content-creation limits, leaving a partial import with no refreshDraft and no kb_imported audit. Merges edgeB-3.
- Evidence: admin.ts:105-118 `for (const f of faqs) { const commit = await putFile(...) }`; src/app/admin/faq/actions.ts:173-176; kb-github.ts:84-98.
- Fix: pass only plan.add plus plan.change and commit them in one Git Data API commit, or cap the batch and report what is left.
- Verifier: confirmed.

### edgeA-5 A failed owner invite email strands a new organization
- Problem: createOrg commits the org and the owner invite (token stored only as a hash), writes the audit, then calls sendEmail, which throws on a provider error. createOrgAction has no try, so the operator gets an error page. Retrying says "That key is taken", there is no resend on the operator page, and only members can invite, so the org has no way to get an owner without a database edit. Merges edgeB-4 and sens-2.
- Evidence: operator.ts:120-135; src/lib/server/email.ts:27; src/app/admin/chat/actions.ts:35; operator.ts:127.
- Fix: send the email inside the db().begin callback after the inserts, so a failed send rolls back and the operator can retry.
- Verifier: confirmed.

### edgeB-1 KB review page does up to 200 ask() calls per load
- Problem: reviewData returns up to 50 unanswered and 50 low-confidence questions; the page runs ask() against live and draft for each, all inside one Promise.all. Each ask makes several queries and a meaning inference. Can exhaust the Postgres pool or time out once the lists fill.
- Evidence: src/app/admin/faq/review/page.tsx:73-83; admin.ts:163, 171 `limit 50`; answers.ts:106-116.
- Fix: compute "now answers" on request (per row or via TryBox); if kept, use words-only, lower limits and small batches.
- Verifier: lowered from High to Medium. Admin-only page, not a common path. Exact query count not verified.

### logicA-3 Accepting an invite can demote an owner
- Problem: inviteMember's already-a-member check uses each member's primary email; acceptInvite accepts any verified email on the account; the upsert sets role = excluded.role with no owner-count guard. An owner invited as editor at a second address is demoted on accept; a sole owner leaves the org with none. Merges edgeA-8 and sens-3.
- Evidence: org-admin.ts:370, 438, 444-445.
- Fix: `do update set role = case when chat_members.role = 'owner' then 'owner' else excluded.role end`.
- Verifier: lowered from Medium to Low. Only an owner can create the invite.

### logicA-4 Last-owner check races
- Problem: ownerCount is read, then the update or delete runs separately, with no lock. Two owners demoting or removing each other at once leave zero owners. Merges edgeA-9 and sens-4.
- Evidence: org-admin.ts:406-409, 417-420.
- Fix: do the check in the same statement, or lock the owner rows in a transaction.
- Verifier: confirmed.

### logicA-5 Leads from a suspended customer go to Emruz
- Problem: notifyTeam uses getSite, which filters inactive orgs and sites. A lead filed before a suspension (new in #105) or site deactivation and confirmed after it is emailed to settings.contactTo, so a customer's visitor details reach Emruz. Merges edgeA-11 and sens-5.
- Evidence: leads.ts:88-89; sites.ts:48-50.
- Fix: read lead_to from chat_sites without the active filters, or skip the email and leave notified_at null.
- Verifier: confirmed.

### Remaining Low findings
Each is summarized in the table; the verifier confirmed every one at the location given. Notes:
- inj-1 and inj-2 need another visitor's log UUID, which only the asking browser receives.
- logicB-3: the only effect is a bare layout for the requester who sent the header.
- edgeB-2: the limit-60 part duplicates logicB-1; kept for the missing index only. Lowered from Medium to Low (admin-only).
- edgeB-5: lowered from Medium to Low. Owners only, nothing secret exposed; the invite row is already committed when the email error shows.
- sens-1: lowered from Medium to Low. Remaining owners can see and withdraw open invites.
- sens-7 overlaps logicB-4 for chat_invites.

## Checked, no finding
- src/proxy.ts:31-40, next.config.ts:47-55: `frame-ancestors *` and the X-Frame-Options exemption apply to exactly /chat/embed; other paths keep DENY and 'none'.
- src/app/api/mcp/route.ts:30, src/lib/server/kits/oauth-core.ts:19-27, 261-264: unknown scopes rejected, empty scope defaults to kits:read, a support:ask-only token cannot reach the kits MCP.
- src/app/oauth/authorize/page.tsx, Consent.tsx: consent shows the server-checked scope; impersonation refused; consent route re-runs checkAuthorize.
- src/app/api/me/route.ts:17: isChatMember computed only for the caller and false while impersonating.
- src/app/chat-admin/member.ts:16-33: sign-in required, impersonation refused, key pattern checked, membership via orgContext (customer orgs only), owner gate, suspended orgs read-only, recent sign-in for writes, KBs resolved only through the caller's org.
- src/app/chat-admin/actions.ts and settings-actions.ts: every changing action uses member/memberKb with write (and owner for people and settings); acceptInviteAction needs recent sign-in, refuses impersonation, uses verified emails.
- src/app/chat-admin/[org]/leads/export/route.ts: membership, impersonation and step-up checked; CSV formula cells escaped (leads-csv.ts:15-19); capped at 10,000 rows.
- src/app/admin/chat/actions.ts:13-38, src/modules/chat/operator.ts:100-112: admin only, no impersonation, recent sign-in; host org cannot be suspended (`kind = 'customer'` guard); update is idempotent and audited; caches cleared.
- src/app/admin/faq/actions.ts, export/route.ts, src/app/admin/ask/actions.ts, src/app/admin/settings/actions.ts:27-30: admin plus recent sign-in; keys validated before GitHub paths; ask id UUID-checked; kb_hold must be a stored signed version.
- src/modules/chat/org-admin.ts and org-settings.ts: every query scoped to ctx.org or a KB id from it; writes call writable(); invites hashed, single use, expiring, verified-email bound, active org only; bots limited to the org's KBs; routes replaced in a transaction with the site row locked.
- src/modules/chat/kb-db.ts:52-118: ensureDraft idempotent; publishDb serialized by `for update`; holdDb accepts only published versions.
- src/modules/chat/handlers/kb.ts:100-170, kb-api.ts: bearer needs support:ask and an active grant; session path same-origin only; body caps and rate limits; CORS `*` without credentials.
- src/modules/chat/handlers/chat.ts, host.ts:83-87: same-origin and known site required; body and query caps; rate limits; eval header ignored in production.
- src/modules/chat/handlers/embed.ts, ui/EmbedFrame.tsx, ui/embed.tsx: postMessage source and origin checked both ways; `*` message carries only the public site key; answer links only open site paths.
- src/modules/chat/embed-core.ts:14-31: visitor tokens HS256, audience and age checked; never grant staff or admin.
- src/modules/chat/sites.ts:44-53: suspended orgs and inactive sites resolve to null.
- SQL across the diff: parameterized postgres templates; the only sql.unsafe builds normSql from a constant column name (digest.ts:7, admin.ts, chat-digest.mts); to_tsquery input reduced to letters and numbers (core.ts:224-232).
- dangerouslySetInnerHTML (ChatWidget, admin FAQ and chat-admin KB pages): renderMarkdown with sanitize-html, http/https/mailto only.
- src/modules/chat/kb-github.ts, tar.ts: repo name checked, paths encoded, tarball size and entry caps, `..` and absolute paths rejected.
- src/modules/chat/pages.ts: server fetch only to siteUrl() sitemap paths with redirect: 'manual'; claim row with expiry.
- netlify/functions/purge-deleted.mts: chat deletes scoped by time and status; chat_events cascade and chat_leads.log_id set null, so no FK failures; unconfirmed-lead window matches LEAD_UNCONFIRMED_DAYS.
- Migrations 031-041: additive only; cascades org → KBs, bots, members, invites, review marks; KB → versions → entries; site → routes; no org delete path in code; chat_members cascades on account delete.
- src/lib/privacy/data.ts chat section: erase order is FK-safe; email lookups use the lower(lead_email) index.
- src/modules/chat/leads.ts:61-77: confirmLead single use via atomic update.
- src/components/SaveBar.tsx: new disabled and inPanel props default to false.

## Dropped
- None. 11 findings were merged as duplicates: edgeA-1 into logicA-6; edgeA-8 and sens-3 into logicA-3; edgeA-9 and sens-4 into logicA-4; edgeA-11 and sens-5 into logicA-5; edgeB-3 into edgeA-4; edgeB-4 and sens-2 into edgeA-5; edgeB-7 into edgeA-13.

## Not reviewed
- Runtime behaviour: no tests, app or meaning model were run; timing races (edgeA-3, logicA-4) and model runtime failures (logicA-6) were read from code, not reproduced.
- Netlify function time limits, Postgres pool size and GitHub rate limits that decide how bad edgeA-4, edgeB-1 and edgeA-2 are in production.
- scripts/* and most UI components were read only lightly by the module logic lane.
- Docs, tests, fixtures, CHANGELOG.md, README.md, lockfiles and LAUNCH/.
- LAUNCH/changelog.md was not updated: the owner asked for the record to be committed alone.
