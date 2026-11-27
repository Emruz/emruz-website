// Chat bot FAQs, sync, search and widget (#93).
// Run: node --conditions=react-server --experimental-strip-types tests/chat-faq.test.mts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const core = await import('../src/lib/server/chat/core.ts');
const {
  AUDIENCES, ANSWER_AT, MAX_ANSWER, REMOVED, anyOf, audiencesFor, canSee, checkFaq, chooseAnswer, confidence, contentHash, decodeEntities,
  faqHash, loadFaqDir, pageText, parseFaqFile, parseFrontmatter, planIsEmpty, planSync, queryGroups, queryWords, sitemapPaths, synonymIndex,
} = core;

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const flat = (s: string) => s.replace(/\s+/g, ' ');

// ---------- Frontmatter ----------
{
  const p = parseFrontmatter('---\nkey: a-b\nquestion: "Is it: quoted?"\naudience: [public, customer]\nfeatured: true\nsort: 5\n---\n\nThe answer.\n');
  assert.ok(p);
  assert.equal(p.data.key, 'a-b');
  assert.equal(p.data.question, 'Is it: quoted?');
  assert.deepEqual(p.data.audience, ['public', 'customer']);
  assert.equal(p.data.featured, true);
  assert.equal(p.data.sort, 5);
  assert.equal(p.body, 'The answer.');
  assert.equal(parseFrontmatter('no frontmatter'), null);
  assert.equal(parseFrontmatter('---\nnot a pair\n---\nx'), null);
  assert.equal(parseFrontmatter('---\nBad-Name: x\n---\nx'), null);
  assert.deepEqual(parseFrontmatter('---\ntags: []\n---\nx')!.data.tags, []);
  assert.equal(Object.getPrototypeOf(parseFrontmatter('---\nkey: x\n---\ny')!.data), null, 'no prototype keys');
}

// ---------- FAQ checks ----------
{
  const ok = checkFaq({ key: 'motiv-price', question: 'Q?', answer: 'A.', audience: ['public'], source: '/motiv#plans', tags: ['Price'] });
  assert.ok(ok.ok);
  if (ok.ok) {
    assert.deepEqual(ok.faq.tags, ['price'], 'tags lowercased');
    assert.equal(ok.faq.featured, false);
    assert.equal(ok.faq.sort, 100);
  }
  const bad = (x: Record<string, unknown>) => {
    const r = checkFaq({ key: 'k', question: 'Q?', answer: 'A.', ...x });
    assert.equal(r.ok, false, JSON.stringify(x));
  };
  bad({ key: 'Bad Key' });
  bad({ key: '-lead' });
  bad({ question: '' });
  bad({ question: 'x'.repeat(301) });
  bad({ answer: 'x'.repeat(MAX_ANSWER + 1) });
  bad({ audience: ['everyone'] });
  bad({ audience: [] });
  bad({ source: 'https://evil.example/' });
  bad({ source: '//evil.example/' });
  bad({ source: 'javascript:alert(1)' });
  bad({ source: '/x" onclick="y' });
  bad({ tags: ['two words'] });
  bad({ actions: ['Bad Action'] });
  bad({ actions: ['page:https://evil.example'] });
  bad({ featured: 'yes' });
  bad({ sort: 1.5 });
  assert.ok(checkFaq({ key: 'k', question: 'Q', answer: 'A', actions: ['page:/kits#pricing', 'self-assessment'] }).ok);
  assert.deepEqual((checkFaq({ key: 'k', question: 'Q', answer: 'A' }) as { faq: { audience: string[] } }).faq.audience, ['public'], 'public by default');

  const f = parseFaqFile('wrong-name.md', '---\nkey: right-name\nquestion: Q?\n---\nA.');
  assert.equal(f.ok, false, 'file name must match key');
  assert.equal(parseFaqFile('right-name.md', '---\nkey: right-name\nquestion: Q?\naudeince: [public]\n---\nA.').ok, false, 'typos in field names are caught');
  assert.ok(parseFaqFile('right-name.md', '---\nkey: right-name\nquestion: Q?\n---\nA.').ok);
}

// ---------- Seeded FAQs ----------
const dir = fileURLToPath(new URL('../content/faq', import.meta.url));
const { faqs, problems } = loadFaqDir(dir);
assert.deepEqual(problems, [], 'every FAQ file is valid');
assert.ok(faqs.length >= 20, 'seeded FAQs');
assert.equal(new Set(faqs.map((f) => f.key)).size, faqs.length, 'keys are unique');
for (const f of faqs) {
  assert.ok(f.source, `${f.key} links its source page`);
  assert.ok(f.answer.length <= 400, `${f.key} answer is short`);
  assert.doesNotMatch(f.answer + f.question, /—/, `${f.key} has no em dashes`);
}
for (const topic of ['motiv', 'kits', 'assessment', 'services', 'vciso', 'subscriptions', 'signin']) {
  assert.ok(faqs.some((f) => f.tags.includes(topic) || f.key.includes(topic)), `an FAQ covers ${topic}`);
}
assert.ok(faqs.some((f) => f.audience.includes('customer')), 'signed-in FAQs');
assert.ok(faqs.some((f) => f.audience.includes('staff')), 'staff FAQs');
assert.ok(faqs.filter((f) => f.featured && f.audience.includes('public')).length >= 4, 'starting questions for visitors');
{
  // Motiv prices in the FAQ match the plans on /motiv
  const motivPage = read('src/app/motiv/page.tsx');
  const prices = [...motivPage.matchAll(/price: '(\$\d+)'/g)].map((m) => m[1]);
  assert.equal(prices.length, 3);
  const answer = faqs.find((f) => f.key === 'motiv-price')!.answer;
  for (const p of prices) assert.ok(answer.includes(p), `motiv-price mentions ${p}`);
}
assert.equal(contentHash(faqs), contentHash([...faqs].reverse()), 'content hash ignores order');

// ---------- Sync plan ----------
{
  const mk = (key: string, answer = 'A.') => (checkFaq({ key, question: `${key}?`, answer }) as { faq: ReturnType<typeof loadFaqDir>['faqs'][number] }).faq;
  const a = mk('a');
  const b = mk('b');
  const c = mk('c');
  const row = (f: { key: string } & Partial<Parameters<typeof planSync>[1][number]>, over: Partial<Parameters<typeof planSync>[1][number]> = {}) => ({
    key: f.key, origin: 'code' as const, code_hash: null, pending_hash: null, admin_edited: false, retired: false, ...over,
  });

  // New database: insert everything
  let p = planSync([a, b], []);
  assert.deepEqual(p.insert.map((f) => f.key), ['a', 'b']);
  assert.ok(!p.update.length && !p.retire.length);

  // Unchanged: nothing to do
  p = planSync([a], [row(a, { code_hash: faqHash(a) })]);
  assert.ok(planIsEmpty(p));

  // Code changed, no admin edit: update
  const a2 = mk('a', 'New answer.');
  p = planSync([a2], [row(a, { code_hash: faqHash(a) })]);
  assert.deepEqual(p.update.map((f) => f.key), ['a']);

  // Code changed, admin edited: admin version stays, code version held as a conflict
  p = planSync([a2], [row(a, { code_hash: faqHash(a), admin_edited: true })]);
  assert.deepEqual(p.conflict.map((f) => f.key), ['a']);
  assert.ok(!p.update.length, 'admin edits are never overwritten');
  // ... and not flagged again once held
  p = planSync([a2], [row(a, { code_hash: faqHash(a), pending_hash: faqHash(a2), admin_edited: true })]);
  assert.ok(planIsEmpty(p));
  // Admin edited, code unchanged: nothing
  p = planSync([a], [row(a, { code_hash: faqHash(a), admin_edited: true })]);
  assert.ok(planIsEmpty(p));

  // File removed: retire unedited rows, flag edited ones, leave admin-created ones alone
  p = planSync([a], [
    row(a, { code_hash: faqHash(a) }),
    row(b, { code_hash: faqHash(b) }),
    row(c, { code_hash: faqHash(c), admin_edited: true }),
    row({ key: 'admin-made' }, { origin: 'admin', admin_edited: true }),
  ]);
  assert.deepEqual(p.retire, ['b']);
  assert.deepEqual(p.removed, ['c']);
  p = planSync([a], [row(a, { code_hash: faqHash(a) }), row(c, { code_hash: faqHash(c), admin_edited: true, pending_hash: REMOVED })]);
  assert.ok(planIsEmpty(p), 'removal flagged once');
  p = planSync([a], [row(a, { code_hash: faqHash(a) }), row(b, { code_hash: faqHash(b), retired: true })]);
  assert.ok(planIsEmpty(p), 'already retired');

  // File back: bring a retired row back
  p = planSync([b], [row(b, { code_hash: faqHash(b), retired: true })]);
  assert.deepEqual(p.update.map((f) => f.key), ['b']);

  // A code key that an admin created first: admin version stays, code held
  p = planSync([a], [row(a, { origin: 'admin', admin_edited: true })]);
  assert.deepEqual(p.conflict.map((f) => f.key), ['a']);
}

// ---------- Audiences ----------
assert.deepEqual(audiencesFor({ signedIn: false }), ['public']);
assert.deepEqual(audiencesFor({ signedIn: true }), ['public', 'customer']);
assert.deepEqual(audiencesFor({ signedIn: true, partner: true }), ['public', 'customer', 'partner']);
assert.deepEqual(audiencesFor({ signedIn: true, staff: true }), ['public', 'customer', 'staff']);
assert.deepEqual(audiencesFor({ signedIn: true, admin: true }), [...AUDIENCES]);
assert.ok(canSee(['public'], ['public']));
assert.ok(!canSee(['staff'], audiencesFor({ signedIn: true })), 'customers never see staff FAQs');
assert.ok(!canSee(['customer'], audiencesFor({ signedIn: false })), 'visitors never see customer FAQs');
assert.ok(!canSee(['admin'], audiencesFor({ signedIn: true, staff: true, partner: true })));

// ---------- Query words, synonyms and groups ----------
assert.deepEqual(queryWords('How much does Motiv Pro cost??'), ['how', 'much', 'does', 'motiv', 'pro', 'cost']);
assert.deepEqual(queryWords('Café   CAFÉ'), ['cafe'], 'accents removed, no repeats');
assert.deepEqual(queryWords("can't sign in"), ['can', 'signin']);
assert.deepEqual(queryWords("'); drop table faqs; --"), ['drop', 'table', 'faqs']);
assert.ok(queryWords('a '.repeat(500) + 'word '.repeat(50)).length <= 12);
assert.deepEqual(queryWords('x'), [], 'single letters skipped');
{
  const syn = synonymIndex([{ term: 'price', synonyms: ['cost', 'pricing'] }, { term: 'kits', synonyms: ['kit', 'skills'] }, { term: 'bad', synonyms: ['two words'] }]);
  assert.deepEqual(syn.get('cost'), ['price', 'cost', 'pricing'], 'any word in a row finds the whole row');
  assert.equal(syn.get('two words'), undefined, 'multi-word synonyms are ignored');
  const groups = queryGroups('What does the kit cost', syn);
  assert.deepEqual(groups, ['what', 'does', 'the', '(kit | kits | skills)', '(cost | price | pricing)']);
  assert.equal(anyOf(['a', '(b | c)']), 'a | (b | c)');
  for (const g of queryGroups(`!&|:*()<>'"\\ hello`, syn)) assert.match(g, /^[a-z0-9 |()]+$/, 'only safe characters reach to_tsquery');
}

// ---------- Confidence and answer choice ----------
assert.equal(confidence({ hits: 2, rank: 0.5 }, 2), 1);
assert.equal(confidence({ hits: 0, rank: 0 }, 2), 0);
assert.equal(confidence({ hits: 1, rank: 0 }, 0), 0);
assert.ok(confidence({ hits: 1, rank: 0.1 }, 3) < ANSWER_AT, 'one word of three is not enough');
assert.ok(confidence({ hits: 2, rank: 0.1 }, 3) >= ANSWER_AT);
{
  const faq = (hits: number, rank = 0.2) => ({ key: 'f', hits, rank });
  const page = (hits: number, rank = 0.2) => ({ path: '/p', hits, rank });
  assert.equal(chooseAnswer([faq(2)], [page(2)], 2).kind, 'faq', 'FAQ wins a tie');
  assert.equal(chooseAnswer([faq(1)], [page(3)], 3).kind, 'page', 'page when no FAQ is good enough');
  assert.equal(chooseAnswer([faq(2)], [page(3)], 3).kind, 'page', 'a clearly better page wins');
  assert.equal(chooseAnswer([faq(1)], [page(1)], 4).kind, 'none');
  assert.equal(chooseAnswer([], [], 2).kind, 'none');
}

// ---------- Page text ----------
{
  const html = `<html><head><title>Motiv: private AI meeting assistant | Emruz</title><script>var x = "<main>";</script></head>
    <body><header><nav>Services Motiv Kits</nav></header><main id="m"><h1>Motiv</h1><p>Records &amp; transcribes&nbsp;meetings.</p>
    <script>alert(1)</script><style>.a{}</style><svg><text>icon</text></svg><!-- note --><ul><li>One</li><li>Two</li></ul></main>
    <footer>Footer text</footer><div data-chat-widget>Questions</div></body></html>`;
  const t = pageText(html);
  assert.equal(t.title, 'Motiv: private AI meeting assistant');
  assert.match(t.body, /^Motiv\. Records & transcribes meetings\. One\. Two/);
  assert.doesNotMatch(t.body, /alert|Footer|Services|icon|note|Questions|\.a\{/);
  assert.equal(pageText('<p>no main</p>').body, '');
  assert.equal(decodeEntities('&#39;&#x41;&lt;&unknown;'), "'A<&unknown;");
  assert.ok(pageText(`<main>${'word '.repeat(10_000)}</main>`).body.length <= 20_000);
}
assert.deepEqual(sitemapPaths(['https://emruz.com', 'https://emruz.com/motiv', 'https://emruz.com/kits/', 'not a url', 'https://emruz.com/a b']), ['/', '/kits', '/motiv']);
{
  const sitemap = read('src/app/sitemap.ts');
  const urls = [...sitemap.matchAll(/\$\{baseUrl\}(\/[a-z0-9/-]+)/g)].map((m) => `https://emruz.com${m[1]}`);
  assert.ok(sitemapPaths(urls).length >= 20, 'sitemap pages are indexed');
}

// ---------- Migration 031 ----------
{
  const sql = read('netlify/database/migrations/031_chat_faq.sql');
  assert.doesNotMatch(sql, /\bdrop\s+(table|column)\b|\balter\s+table\b[^;]*\b(drop|rename|type)\b/i, 'additive only');
  assert.match(sql, /create table if not exists faqs/);
  assert.match(sql, /create table if not exists chat_synonyms/);
  assert.match(sql, /create table if not exists chat_pages/);
  assert.match(sql, /create table if not exists chat_sync/);
  for (const a of AUDIENCES) assert.ok(sql.includes(`'${a}'`), `migration allows audience ${a}`);
  const seed = /insert into chat_synonyms[\s\S]*?on conflict/.exec(sql)![0];
  for (const m of seed.matchAll(/\('([^']+)', array\[([^\]]+)\]/g)) {
    assert.match(m[1], /^[a-z0-9]{2,40}$/);
    for (const w of m[2].split(',')) assert.match(w.trim().replace(/'/g, ''), /^[a-z0-9]{2,40}$/, `synonym ${w}`);
  }
}

// ---------- Wiring ----------
{
  const route = flat(read('src/app/api/chat/route.ts'));
  assert.match(route, /export async function GET/);
  assert.match(route, /export async function POST/);
  assert.equal((route.match(/sameOrigin\(req\)/g) ?? []).length, 2, 'both handlers check the origin');
  assert.match(route, /rateLimitCheck\(/);
  assert.match(route, /'retry-after'/);
  assert.match(route, /ensureFaqsSynced\(\)/);
  assert.match(route, /chatAudiences\(\)/);
  assert.match(route, /after\(\(\) => refreshPageIndex\(\)\)/);
  assert.match(route, /cache-control': 'no-store'/);

  const faq = flat(read('src/lib/server/chat/faq.ts'));
  assert.match(faq, /audience && \$\{audiences\}::text\[\]/, 'search filters by audience');
  assert.equal((faq.match(/audience && \$\{audiences\}::text\[\]/g) ?? []).length, 3, 'search, by key and featured all filter by audience');
  assert.match(faq, /pg_advisory_xact_lock/);
  assert.match(faq, /if \(!faqs\.length\) return null/, 'a missing folder never retires everything');
  assert.match(faq, /renderMarkdown\(f\.answer\)/, 'answers are sanitized');

  const pages = flat(read('src/lib/server/chat/pages.ts'));
  assert.match(pages, /\$\{SITE_URL\}\$\{path\}/, 'only this site is fetched');
  assert.match(pages, /redirect: 'manual'/);
  assert.match(pages, /AbortSignal\.timeout/);

  const layout = read('src/app/layout.tsx');
  assert.match(layout, /<ChatWidget \/>/, 'chat shows on every page');
  const widget = flat(read('src/components/ChatWidget.tsx'));
  assert.match(widget, /closest\('form'\)/, 'launcher tucks away while a form is being filled in');
  assert.match(widget, /Cookie choice/, 'launcher stays clear of the cookie banner');
  assert.match(widget, /role="dialog"/);
  assert.match(widget, /aria-live="polite"/);
  assert.match(widget, /Escape/);
  assert.match(widget, /print:hidden/);
  assert.doesNotMatch(widget, /https?:\/\//, 'no third-party domains');

  const config = read('next.config.ts');
  assert.match(config, /outputFileTracingIncludes/);
  assert.match(config, /content\/faq/);
  assert.match(config, /EMRUZ_BUILD_ID/);
}

console.log('chat-faq tests passed');
