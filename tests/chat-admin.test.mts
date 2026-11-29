// Chat bot admin (#97): FAQ editor, conflicts, synonyms, review, digest, export and import.
// Run: node --conditions=react-server --experimental-strip-types tests/chat-admin.test.mts
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const core = await import('../src/modules/chat/core.ts');
const {
  EXPORT_MARK, checkFaq, exportFaqs, faqHash, faqToMarkdown, parseFaqExport, parseFaqFile, parseSynonymsText, planImport, synonymsToText,
} = core;
const digest = await import('../src/modules/chat/digest.ts');
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const flat = (s: string) => s.replace(/\s+/g, ' ');

const fixtureDir = fileURLToPath(new URL('./fixtures/kb/entries', import.meta.url));
const faqs = readdirSync(fixtureDir).filter((n) => n.endsWith('.md')).map((n) => (parseFaqFile(n, readFileSync(`${fixtureDir}/${n}`, 'utf8')) as { faq: Parameters<typeof faqHash>[0] }).faq);

// ---------- Export and import round trip ----------
{
  // Every seeded FAQ survives faqToMarkdown -> parseFaqFile unchanged
  for (const f of faqs) {
    const back = parseFaqFile(`${f.key}.md`, faqToMarkdown(f));
    assert.ok(back.ok, `${f.key} reads back`);
    if (back.ok) assert.equal(faqHash(back.faq), faqHash(f), `${f.key} is unchanged`);
  }
  // Awkward values too
  const odd = (checkFaq({
    key: 'odd', question: '"Quoted": [a, b] true', answer: 'Line one.\n\n---\n\nLine two: with a colon.', audience: ['customer', 'staff'],
    source: '/a?b=c#d', tags: ['x1'], actions: ['page:/kits'], featured: true, sort: 3,
  }) as { faq: (typeof faqs)[number] }).faq;
  for (const q of ['true', '42', '[x]', "'single'", 'plain: with colon']) {
    const f = { ...odd, question: q };
    const back = parseFaqFile('odd.md', faqToMarkdown(f));
    assert.ok(back.ok && back.faq.question === q, `question ${q} reads back`);
  }
  const md = exportFaqs([...faqs, odd], 'note');
  const parsed = parseFaqExport(md);
  assert.deepEqual(parsed.problems, []);
  assert.equal(parsed.faqs.length, faqs.length + 1);
  assert.deepEqual(parsed.faqs.map(faqHash).sort(), [...faqs, odd].map(faqHash).sort(), 'export then import loses nothing');
  assert.ok(md.startsWith('# Emruz FAQ export'));

  // Problems
  assert.match(parseFaqExport('no marks here').problems[0], /No FAQs found/);
  const dup = parseFaqExport(`${EXPORT_MARK}\n${faqToMarkdown(odd)}${EXPORT_MARK}\n${faqToMarkdown(odd)}`);
  assert.match(dup.problems[0], /more than once/);
  const bad = parseFaqExport(`${EXPORT_MARK}\n---\nkey: x\nquestion: Q\nsource: https://evil.example\n---\nA`);
  assert.match(bad.problems[0], /source must be a page on this site/);
  assert.match(parseFaqExport('x'.repeat(1_000_001)).problems[0], /too large/);
  assert.equal(checkFaq({ key: 'k', question: 'Q', answer: `A ${EXPORT_MARK} B` }).ok, false, 'an answer cannot break the export');
  assert.equal((checkFaq({ key: 'k', question: 'Two\nlines', answer: 'A' }) as { faq: { question: string } }).faq.question, 'Two lines');

  // Plan
  const current = new Map(faqs.map((f) => [f.key, f]));
  const changed = { ...faqs[0], answer: 'Changed.' };
  const plan = planImport([changed, faqs[1], odd], current);
  assert.deepEqual(plan.change.map((f) => f.key), [faqs[0].key]);
  assert.deepEqual(plan.same, [faqs[1].key]);
  assert.deepEqual(plan.add.map((f) => f.key), ['odd']);
}

// ---------- Synonyms ----------
{
  const rows = [{ term: 'price', synonyms: ['cost', 'pricing'] }, { term: 'kits', synonyms: ['kit'] }];
  const text = synonymsToText(rows);
  assert.equal(text, 'kits: kit\nprice: cost, pricing');
  const r = parseSynonymsText(`# comment\n${text}\n\nPrice2: Cost, cost, price2`);
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.rows.at(-1), { term: 'price2', synonyms: ['cost'] }, 'lowercased, repeats and the term itself dropped');
  for (const [t, re] of [
    ['no colon', /colon/], ['two words: x', /colon/], ['ab: cd\nab: ef', /twice/], ['ab: two words', /not one word/], ['ab:', /1 to 20/],
    [`ab: ${Array.from({ length: 21 }, (_, i) => `w${i}`).join(', ')}`, /1 to 20/],
  ] as const) {
    const x = parseSynonymsText(t);
    assert.ok(!x.ok && re.test(x.error), `${t} -> ${x.ok ? 'ok' : x.error}`);
  }
}

// ---------- Digest ----------
{
  const { digestEmail, digestIsEmpty, digestRecipients, normSql } = digest;
  assert.deepEqual(digestRecipients({ chat_digest_to: 'A@emruz.com, b@emruz.com, nope' }, 'admin@emruz.com'), ['a@emruz.com', 'b@emruz.com']);
  assert.deepEqual(digestRecipients({ alert_emails: 'sec@emruz.com' }, 'admin@emruz.com'), ['sec@emruz.com']);
  assert.deepEqual(digestRecipients({ chat_digest_to: '' }, 'Admin@emruz.com'), ['admin@emruz.com']);
  assert.deepEqual(digestRecipients({}, undefined), []);
  const data = { questions: 40, answered: 30, unanswered: 10, ratedUp: 5, ratedDown: 2, leads: 3, asks: 1, lowRated: 2, top: [{ question: 'do you  do hipaa', count: 4 }] };
  const m = digestEmail(data, 'https://emruz.com');
  assert.equal(m.subject, 'Chat review: 10 unanswered of 40, 1 Ask Emruz');
  for (const s of ['40 questions, 30 answered, 10 not answered.', '1 Ask Emruz question waiting: https://emruz.com/admin/ask', '2 knowledge base entries are rated mostly not helpful', '4 x do you do hipaa', 'https://emruz.com/admin/faq/review']) {
    assert.ok(m.text.includes(s), s);
  }
  assert.ok(digestIsEmpty({ ...data, questions: 0, asks: 0 }));
  assert.ok(!digestIsEmpty({ ...data, questions: 0, asks: 1 }));
  assert.equal(normSql('q'), "trim(regexp_replace(regexp_replace(lower(q), '[^a-z0-9 ]+', ' ', 'g'), ' +', ' ', 'g'))");

  const fn = flat(read('netlify/functions/chat-digest.mts'));
  assert.match(fn, /export const config = \{ schedule: '23 15 \* \* 1' \}/, 'weekly');
  assert.doesNotMatch(fn, /from 'next|@\/|server-only/, 'standalone function');
  assert.match(fn, /if \(digestIsEmpty\(data\)\)/);
  assert.match(fn, /not exists \(select 1 from chat_review_done/, 'done questions left out');
}

// ---------- Migration 034 ----------
{
  const sql = read('netlify/database/migrations/034_chat_review.sql');
  assert.doesNotMatch(sql, /\bdrop\s+(table|column)\b|\balter\s+table\b/i, 'additive only');
  assert.match(sql, /create table if not exists chat_review_done/);
}

// ---------- Admin rules (#97, #98: edits go to the emruz-kb draft) ----------
{
  const admin = flat(read('src/modules/chat/admin.ts'));
  assert.match(admin, /putFile\(entryPath\(f\.key\), faqToMarkdown\(f\), `\$\{originalKey \? 'Update' : 'Add'\} \$\{f\.key\}`, DRAFTS, author\)/, 'saving commits to the drafts branch');
  assert.match(admin, /deleteFile\(entryPath\(key\), `Remove \$\{key\}`, DRAFTS, author\)/);
  assert.match(admin, /putFile\(SYNONYMS_FILE/);
  assert.doesNotMatch(admin, /update faqs|insert into faqs|, MAIN, author/, 'admins never write the database copy or main directly');
  assert.match(admin, /not exists \(select 1 from chat_review_done d/);
  assert.match(admin, /group by l\.faq_key, l\.kb_version/, 'low ratings per version');

  const actions = flat(read('src/app/admin/faq/actions.ts'));
  assert.match(actions, /^'use server';/);
  assert.match(actions, /if \(!isAdmin\(a\)\) notFound\(\); requireRecentSignIn\(a, back\);/, 'admins only, with a recent sign-in');
  const exported = [...actions.matchAll(/export async function (\w+)\(/g)].map((m) => m[1]);
  assert.ok(exported.length >= 8);
  for (const name of exported) {
    const body = actions.slice(actions.indexOf(`export async function ${name}(`));
    const next = body.indexOf('export async function', 10);
    assert.match(next > 0 ? body.slice(0, next) : body, /await admin\(/, `${name} checks for an admin`);
  }
  assert.match(actions, /if \(form\.get\('apply'\) === '1'\)/, 'import applies only after a preview');

  for (const p of ['page.tsx', '[key]/page.tsx', 'new/page.tsx', 'synonyms/page.tsx', 'review/page.tsx', 'import/page.tsx', 'versions/page.tsx']) {
    assert.match(read(`src/app/admin/faq/${p}`), /if \(!isAdmin\(account\)\) notFound\(\)/, `${p} is admin only`);
  }
  assert.match(flat(read('src/app/admin/faq/page.tsx')), /dangerouslySetInnerHTML=\{\{ __html: renderMarkdown\(e\.answer\) \}\}/, 'answers show under each question');
  const review = flat(read('src/app/admin/faq/review/page.tsx'));
  assert.match(review, /version: current \}\), ask\(q\.question, \{ audiences: \[\.\.\.ALL\], signedIn: true, version: DRAFT \}\)/, 'review compares the live version and the draft');
  const exp = flat(read('src/app/admin/faq/export/route.ts'));
  assert.match(exp, /if \(!isAdmin\(a\)\) return new Response\('Not found', \{ status: 404 \}\)/);
  assert.match(exp, /'cache-control': 'no-store'/);
  for (const f of ['src/app/admin/faq/FaqForm.tsx', 'src/app/admin/faq/synonyms/page.tsx', 'src/app/admin/faq/import/ImportForm.tsx']) {
    assert.match(read(f), /<SaveBar/, `${f}: SaveBar at the top`);
  }
  assert.match(read('src/components/AccountMenu.tsx'), /href: '\/admin\/faq'/);
  assert.match(read('scripts/faq-split.mjs'), /<!-- faq -->/);
  assert.equal(EXPORT_MARK, '<!-- faq -->');
}

// ---------- Security pass: request size ----------
{
  const h = flat(read('src/modules/chat/handlers/chat.ts'));
  assert.match(h, /const tooLarge = \(req: Request\) => Number\(req\.headers\.get\('content-length'\) \?\? 0\) > MAX_BODY;/);
  for (const fn of ['chatPost', 'chatEventPost', 'chatLeadPost']) {
    assert.match(h, new RegExp(`export async function ${fn}\\(req: Request\\) \\{ (// [^/]*)?if \\(tooLarge\\(req\\)\\) return Response\\.json\\(\\{ ok: false \\}, \\{ status: 413`), `${fn} refuses large bodies`);
  }
}
console.log('chat request size checks passed');
