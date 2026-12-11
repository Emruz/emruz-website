// Banned copy (#131): voice.md (approved 2026-12-04) bans em dashes, UK "licence" and a list of
// phrases. Fails if any comes back in the site copy. Run: npm test
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(p, 'utf8');

const PAGES = [
  'src/app/page.tsx',
  'src/app/motiv/page.tsx',
  'src/app/motiv/brain/page.tsx',
  'src/app/kits/page.tsx',
  'src/app/motiv/security/page.tsx',
  'src/app/motiv/privacy/page.tsx',
  'src/app/motiv/brain/restore/page.tsx',
];
const REVIEWED = [...PAGES, 'src/content/products.ts', 'src/content/kits.ts', 'src/content/brain.ts'];

// Published framework text is quoted word for word (NIST CSF, NIST 800-171, SCF), so it is not site copy.
const VERBATIM = new Set(['src/content/csf.ts', 'src/content/nist171.ts', 'src/content/scf']);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (VERBATIM.has(p)) return [];
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx|json)$/.test(p) ? [p] : [];
  });
}

/** Banned everywhere in src/content and the pages above: owner bans, em dashes and UK spelling. */
const BANNED: [RegExp, string][] = [
  [/—/, 'em dash'],
  [/licence/i, '"licence" (use "license")'],
  [/otter-style/i, 'competitor name ("Otter-style")'],
  [/\bunderstood\b/i, '"understood"'],
  [/put it to work/i, '"put it to work"'],
  [/\bin hand\b/i, '"in hand"'],
  [/ai-powered/i, '"AI-powered"'],
  [/100% private/i, '"100% private"'],
  [/completely private/i, '"completely private"'],
  [/nothing ever leaves/i, '"nothing ever leaves"'],
];

/** voice.md starting list of AI tells, checked on the reviewed pages and their content files. */
const AI_TELLS: RegExp[] = [
  /\b(unlock|unleash|supercharge|turbocharge)/i,
  /\b(seamless|effortless)/i,
  /\b(elevate|empower|revolutioni[sz]e|transform)/i,
  /\b(leverage|utili[sz]e)/i,
  /\b(robust|cutting-edge|state-of-the-art|best-in-class|world-class)\b/i,
  /\b(game-changer|next-level|paradigm shift)/i,
  /\b(synergy|holistic)\b/i,
  /\bsolutions?\b/i,
  /\b(delve|tapestry|realm|landscape|testament|embark)\b/i,
  /fast-paced world|ever-evolving/i,
  /it['’]s not just/i,
  /whether you['’]re/i,
  /let['’]s dive in|here['’]s the thing|buckle up/i,
];

const scanned = [...files('src/content'), ...PAGES];
assert.ok(scanned.includes('src/content/brain.ts') && scanned.length > 10, 'scans src/content and the pages');
for (const f of scanned) {
  const text = read(f);
  for (const [re, what] of BANNED) assert.doesNotMatch(text, re, `${f} contains ${what}`);
}
for (const f of REVIEWED) {
  const text = read(f);
  for (const re of AI_TELLS) assert.doesNotMatch(text, re, `${f} contains a banned AI tell (${re})`);
}

// The test itself catches what it should
for (const [sample, re] of [['Otter-style notes', BANNED[2][0]], ['a lifetime licence', BANNED[1][0]], ['a — b', BANNED[0][0]]] as const) {
  assert.match(sample, re);
}

// Specific fixes from the review that should not regress
const brain = read('src/content/brain.ts');
assert.match(brain, /\$\{NOTICE_DAYS\} days later/, 'the reservation FAQ uses NOTICE_DAYS');
assert.doesNotMatch(brain, /seven days/i);
assert.match(read('src/app/motiv/page.tsx'), /\{salesOpen \? 'Now available' : 'Coming soon'\}/, 'the /motiv badge follows the sales setting');

const brainPage = read('src/app/motiv/brain/page.tsx');
for (const key of ['full', 'not_open']) {
  assert.match(brainPage, new RegExp(`${key}: ".*Join the waiting list`), `reservation error ${key} gives a next step`);
}
const kitsPage = read('src/app/kits/page.tsx');
assert.match(kitsPage, /owned: '[^']*\. Find it in your account/, 'the owned notice gives a next step');
assert.match(kitsPage, /no_upgrade: '[^']*\. Choose Buy or Subscribe/, 'the no_upgrade notice gives a next step');

const { buyLabel } = await import('../src/content/kits.ts');
assert.equal(buyLabel({ pack: 'all', name: 'Kit Pass' }, 'once'), 'Buy Emruz Kit Pass', 'the bundle is the Emruz Kit Pass (#139)');
assert.equal(buyLabel({ pack: 'all', name: 'Kit Pass' }, 'lifetime'), 'Buy Emruz Kit Pass with lifetime updates', 'lifetime label matches the FAQ limit');

for (const f of REVIEWED) assert.doesNotMatch(read(f), /testing kit/i, `${f}: the free Release Kit skills are called free skills`);

console.log('brand copy tests passed');
