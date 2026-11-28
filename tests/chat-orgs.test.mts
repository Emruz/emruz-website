// Chat product (#100): organizations, knowledge bases, bots and page routing.
// Run: node --conditions=react-server --experimental-strip-types tests/chat-orgs.test.mts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

// Module files import each other without extensions, as Next does
registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx);
    } catch (e) {
      if (spec.startsWith('.') && !/\.[cm]?[jt]sx?$|\.json$/.test(spec)) return next(`${spec}.ts`, ctx);
      throw e;
    }
  },
});

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const flat = (s: string) => s.replace(/\s+/g, ' ');
const r = await import('../src/modules/chat/routing.ts');

// ---------- Paths ----------
{
  const { cleanPath } = r;
  assert.equal(cleanPath('/pricing'), '/pricing');
  assert.equal(cleanPath('/a/b?x=1#top'), '/a/b', 'no query or fragment');
  assert.equal(cleanPath('/'), '/');
  for (const bad of ['pricing', '//evil.example/x', '/a/../b', '/a b', 'javascript:alert(1)', null, 5, `/${'a'.repeat(400)}`]) {
    assert.equal(cleanPath(bad), null, `refuses ${String(bad).slice(0, 30)}`);
  }
}

// ---------- Route matching ----------
{
  const { routeMatches, globMatches } = r;
  const prefix = (path: string) => ({ match: 'prefix' as const, path });
  assert.ok(routeMatches(prefix('/products/a'), '/products/a'));
  assert.ok(routeMatches(prefix('/products/a'), '/products/a/specs'));
  assert.ok(routeMatches(prefix('/products/a/'), '/products/a/specs'), 'a trailing slash is the same prefix');
  assert.ok(!routeMatches(prefix('/products/a'), '/products/ab'), 'prefixes match whole segments');
  assert.ok(routeMatches(prefix('/'), '/anything'), '/ matches every page');
  const pat = (path: string) => ({ match: 'pattern' as const, path });
  assert.ok(routeMatches(pat('/docs/*/install'), '/docs/v2/install'));
  assert.ok(!routeMatches(pat('/docs/*/install'), '/docs/v2/beta/install'), '* stays in one segment');
  assert.ok(routeMatches(pat('/docs/**/install'), '/docs/v2/beta/install'), '** crosses segments');
  assert.ok(!routeMatches(pat('/docs/*'), '/docs'));
  assert.ok(!routeMatches(pat('/a.b'), '/axb'), 'dots are literal');
  assert.equal(globMatches('/x(y)', '/x(y)'), true, 'other characters are literal');
  assert.ok(globMatches('/a*c', '/abbbc') && !globMatches('/a*c', '/abbb'));
  assert.ok(globMatches('/**', '/') && globMatches('/**', '/a/b/c'));
  // Nothing a pattern can do makes matching slow
  const t = Date.now();
  assert.ok(!globMatches(`/${'**/'.repeat(40)}x`, `/${'a/'.repeat(140)}y`));
  assert.ok(!globMatches(`/${'*a'.repeat(60)}`, `/${'a'.repeat(250)}b`));
  assert.ok(Date.now() - t < 500, 'patterns match quickly');
}

// ---------- Picking a bot ----------
{
  const { pickBot } = r;
  const routes = [
    { position: 20, match: 'prefix' as const, path: '/support', bot: 'support' },
    { position: 10, match: 'prefix' as const, path: '/products/a', bot: 'product-a' },
    { position: 30, match: 'pattern' as const, path: '/products/*/pricing', bot: 'sales' },
    { position: 5, match: 'prefix' as const, path: '/old', bot: 'retired' },
  ];
  const bots = ['general', 'support', 'product-a', 'sales'];
  const pick = (path: string | null, forced: string | null = null) => pickBot({ routes, path, forced, bots, fallback: 'general' });
  assert.equal(pick('/support/billing'), 'support');
  assert.equal(pick('/products/a/pricing'), 'product-a', 'the lower position wins');
  assert.equal(pick('/products/b/pricing'), 'sales');
  assert.equal(pick('/about'), 'general', 'no route: the default');
  assert.equal(pick(null), 'general');
  assert.equal(pick('/old/page'), 'general', 'a route to an inactive bot is skipped');
  assert.equal(pick('/support', 'sales'), 'sales', 'data-bot forces a bot');
  assert.equal(pick('/support', 'other-org-bot'), 'support', 'a forced bot must be one of this site\'s');
  assert.equal(pickBot({ routes: [], path: '/', forced: null, bots: [], fallback: 'general' }), null, 'no bots, no answer');
}

// ---------- Versions ----------
{
  const { nextDbVersion, DB_VERSION } = r;
  assert.equal(nextDbVersion([]), 'v1');
  assert.equal(nextDbVersion(['v1', 'v2', 'v10']), 'v11');
  assert.equal(nextDbVersion(['draft', 'v3']), 'v4');
  assert.ok(DB_VERSION.test('v12') && !DB_VERSION.test('v0') && !DB_VERSION.test('draft'));
}

// ---------- Migration 037 ----------
{
  const m = read('netlify/database/migrations/037_chat_orgs.sql');
  assert.doesNotMatch(m, /\bdrop table\b|\brename\b|alter column/i, 'additive only, so a rollback works');
  assert.doesNotMatch(m, /alter table kb_(versions|entries)/, "emruz.com's knowledge base tables don't change");
  assert.match(m, /insert into chat_orgs \(key, name, kind\) values \('emruz', 'Emruz', 'host'\)/);
  assert.match(m, /insert into chat_kbs \(org, key, name, source\) values \('emruz', 'emruz', 'Emruz', 'github'\)/);
  assert.match(m, /insert into chat_bots \(org, key, name, kbs\)/);
  assert.match(m, /update chat_sites set default_bot = \(select id from chat_bots where org = 'emruz' and key = 'questions'\)/, 'emruz.com keeps answering with its bot');
  assert.match(m, /foreign key \(kb, version\) references chat_kb_versions\(kb, version\) on delete cascade/);
  assert.match(m, /check \(color ~ '\^#\[0-9a-f\]\{6\}\$'\)/, 'colors are plain hex');
  for (const t of ['chat_logs', 'chat_leads', 'chat_review_done']) assert.match(m, new RegExp(`alter table ${t}\\s+add column if not exists org text not null default 'emruz';`));
}

// ---------- Isolation and wiring ----------
{
  const bots = flat(read('src/modules/chat/bots.ts'));
  assert.match(bots, /from chat_kbs k where k\.id = any\(b\.kbs\) and k\.org = b\.org/, "a bot only gets its own organization's knowledge bases");
  assert.match(bots, /from chat_bots b where b\.org = \$\{site\.org\} and b\.active/, "a site only gets its own organization's bots");
  assert.match(bots, /join chat_bots b on b\.id = r\.bot and b\.org = \$\{site\.org\}/);
  const kbDb = flat(read('src/modules/chat/kb-db.ts'));
  for (const q of kbDb.match(/from chat_kb_entries[^`]*/g) ?? []) assert.match(q, /kb = \$\{kb\}/, `scoped to one knowledge base: ${q.slice(0, 60)}`);
  assert.match(kbDb, /actions: \[\]/, 'customer entries offer no actions');
  const sites = flat(read('src/modules/chat/sites.ts'));
  assert.match(sites, /const audiences: Audience\[\] = site\.host \? await visitorAudiences\(site, req\.headers\.get\(VISITOR_HEADER\)\) : \['public'\];/, 'customers are public only');
  assert.match(sites, /join chat_orgs o on o\.key = s\.org and o\.active/, 'a suspended organization answers nothing');
  const answers = flat(read('src/modules/chat/bot-answers.ts'));
  assert.match(answers, /if \(r\.answer\.kind !== 'none'\) return/, 'the first knowledge base that answers wins');
  const chat = flat(read('src/modules/chat/handlers/chat.ts'));
  assert.match(chat, /const \{ kb, kbVersion, \.\.\.reply \} = await askBot/, 'knowledge base ids stay on the server');
  assert.match(chat, /return Response\.json\(\{ \.\.\.reply, bot: botView\(bot\), log \}/);
  const widget = flat(read('src/modules/chat/ui/ChatWidget.tsx'));
  assert.match(widget, /You're now asking \$\{b\.name\}\./, 'the chat says when the bot changes');
  assert.match(widget, /const page = embed \? embed\.path : pathname;/);
  const frame = flat(read('src/modules/chat/ui/EmbedFrame.tsx'));
  assert.match(frame, /if \(d\?\.type === 'emruz-chat:page'\) setParent\(\(p\) => \(p && p\.origin === e\.origin \? \{ \.\.\.p, path \} : p\)\);/);
}

// ---------- Rare words count more, ties ask (#100) ----------
{
  const core = await import('../src/modules/chat/core.ts');
  const { groupWeights, weightedCoverage, confidence, chooseAnswer, ANSWER_AT, tooClose } = core;
  // "how many products do you have" in Product A's knowledge base: "products" is in both entries, "many" in none
  const w = groupWeights([0, 2], 2, [true, true]);
  assert.ok(w[0] > 5 * w[1], 'a word found nowhere counts far more than one found everywhere');
  const price = { hits: 1, exact: 1, rank: 0.6, matched: [1], exactMatched: [1] };
  const what = { hits: 1, exact: 1, rank: 0.6, matched: [1], exactMatched: [1] };
  assert.ok(weightedCoverage(price, w) < 0.2);
  assert.ok(confidence(price, 2, w) < ANSWER_AT, 'matching only the common word is not an answer');
  assert.equal(chooseAnswer([price, what], [], 2, { faqs: w }).kind, 'none');
  // Without weights the same match used to answer
  assert.ok(confidence({ hits: 1, exact: 1, rank: 0.6 }, 2) < ANSWER_AT, 'a half match is never lifted over the line by rank');

  // "how much is product a": "much" is rare and matches the price entry
  const w2 = groupWeights([1, 2], 2, [true, true]);
  const priceHit = { hits: 2, exact: 2, rank: 0.9, matched: [0, 1], exactMatched: [0, 1] };
  const whatHit = { hits: 1, exact: 1, rank: 0.5, matched: [1], exactMatched: [1] };
  const c = chooseAnswer([priceHit, whatHit], [], 2, { faqs: w2 });
  assert.equal(c.kind, 'faq');

  // A word in every entry ("emruz" on emruz.com) still answers when it is the whole question
  const w3 = groupWeights([26], 26, [true]);
  assert.ok(confidence({ hits: 1, exact: 1, rank: 0.8, matched: [0], exactMatched: [0] }, 1, w3) >= ANSWER_AT);

  // Two entries too close to call: "Did you mean" with both
  const a = { hits: 2, exact: 2, rank: 0.5, matched: [0, 1], exactMatched: [0, 1] };
  const b = { hits: 2, exact: 2, rank: 0.48, matched: [0, 1], exactMatched: [0, 1] };
  assert.ok(tooClose(a, b, w2));
  const tie = chooseAnswer([a, b], [], 2, { faqs: w2 });
  assert.equal(tie.kind, 'none');
  assert.equal(tie.kind === 'none' && tie.ambiguous, true);
  assert.ok(!tooClose(a, { ...b, rank: 0.2 }, w2), 'a clearly lower rank is not a tie');
  // The entry whose question reads like the visitor's wins a tie ("what is motiv")
  const { questionSimilarity, byWeightedMatch } = core;
  assert.equal(questionSimilarity('what is motiv', 'What is Motiv?'), 1);
  assert.ok(questionSimilarity('what is motiv', 'Does Motiv send my recordings anywhere?') < 0.2);
  const exactQ = { ...a, rank: 0.4, similar: 1 };
  const otherQ = { ...b, rank: 0.5, similar: 0.15 };
  assert.ok(!tooClose(exactQ, otherQ, w2), 'a matching question is not a tie');
  assert.deepEqual([otherQ, exactQ].sort(byWeightedMatch(w2)), [exactQ, otherQ], 'and sorts first');
  assert.equal(chooseAnswer([exactQ, otherQ], [], 2, { faqs: w2 }).kind, 'faq');
  const flat2 = (x: string) => x.replace(/\s+/g, ' ');
  assert.match(flat2(read('src/modules/chat/bot-answers.ts')), /if \(r\.answer\.kind === 'none' && r\.answer\.confidence >= ANSWER_AT\) return/, 'a tie in one knowledge base is not settled by guessing from the next');
  // Stop words count for nothing
  assert.deepEqual(groupWeights([5, 0], 10, [false, true]).map((x) => x > 0), [false, true]);
}

// ---------- Other ways to ask (#100) ----------
{
  const core = await import('../src/modules/chat/core.ts');
  const kbc = await import('../src/modules/chat/kb-core.ts');
  const { checkFaq, faqToMarkdown, parseFaqFile, faqHash, bestSimilarity, MAX_ALSO } = core;
  const base = { key: 'what-is-emruz', question: 'What is Emruz?', answer: 'A consultancy.' };
  const r = checkFaq({ ...base, also: ['What does Emruz do?', ' Who is  Emruz? ', 'what is emruz?', 'What does Emruz do?'] });
  assert.ok(r.ok);
  if (r.ok) {
    assert.deepEqual(r.faq.also, ['What does Emruz do?', 'Who is Emruz?'], 'trimmed, without repeats or the question itself');
    const md = faqToMarkdown(r.faq);
    assert.match(md, /^also: What does Emruz do\? \| Who is Emruz\?$/m, 'one line in the file, with | between');
    const back = parseFaqFile('what-is-emruz.md', md);
    assert.ok(back.ok && back.ok && JSON.stringify(back.faq.also) === JSON.stringify(r.faq.also), 'files round-trip');
  }
  assert.equal(checkFaq({ ...base, also: Array.from({ length: MAX_ALSO + 1 }, (_, i) => `Q${i}`) }).ok, false, 'at most 10');
  assert.equal(checkFaq({ ...base, also: ['x'.repeat(301)] }).ok, false);
  // An entry without other phrasings keeps its hash, so nothing looks changed
  const plain = checkFaq(base);
  assert.ok(plain.ok);
  if (plain.ok) {
    assert.deepEqual(plain.faq.also, []);
    assert.equal(faqHash(plain.faq), faqHash({ ...plain.faq, also: undefined as never }));
    assert.doesNotMatch(faqToMarkdown(plain.faq), /^also:/m);
    // And bundles leave it out, so older apps see the same entries
    const payload = JSON.parse(kbc.buildPayload({ version: 'v2026.11.2', commit: 'c', published_at: null, entries: [kbc.toEntry(plain.faq)], synonyms: [] }));
    assert.equal('also' in payload.entries[0], false);
    const withAlso = JSON.parse(kbc.buildPayload({ version: 'v2026.11.2', commit: 'c', published_at: null, entries: [{ ...kbc.toEntry(plain.faq), also: ['Who is Emruz?'] }], synonyms: [] }));
    assert.deepEqual(withAlso.entries[0].also, ['Who is Emruz?']);
  }
  // Matching takes the closest phrasing
  assert.equal(bestSimilarity('what does emruz do', 'What is Emruz?', ['What does Emruz do?']), 1);
  assert.equal(bestSimilarity('what does emruz do', 'What is Emruz?', null), core.questionSimilarity('what does emruz do', 'What is Emruz?'));
  const m = read('netlify/database/migrations/038_kb_also.sql');
  assert.doesNotMatch(m, /\bdrop table\b|alter column|\brename\b/i);
  assert.match(m, /alter table kb_entries\s+add column if not exists also text\[\] not null default '\{\}';/, 'a default the previous deploy can live with');
  assert.match(m, /setweight\(to_tsvector\('english', coalesce\(new\.question, ''\) \|\| ' ' \|\| array_to_string\(new\.also, ' '\)\), 'A'\)/, 'searched like the question');
}

// ---------- The draft is read at the commit a save made (#100) ----------
{
  const admin = flat(read('src/modules/chat/admin.ts'));
  assert.equal((admin.match(/await \((commit|last) \? refreshDraft\((commit|last)\) : refreshDraft\(undefined, true\)\);/g) ?? []).length, 4, 'every save reads its own commit, or repairs a stale copy');
  const gh = flat(read('src/modules/chat/kb-github.ts'));
  assert.match(gh, /return r\?\.commit\.sha \?\? \(await branchSha\(branch\)\) \?\? false;/);
}

console.log('chat orgs tests passed');
