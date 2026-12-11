// Kit Pass and Free Kit (#139): names, the Kit Pass price rule, the free set per pack served to
// a free account, the upgrade message on paid skills, and free-to-paid conversion per free skill.
// Run: node --conditions=react-server --experimental-strip-types tests/kits-pass.test.mts
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  BUNDLE_PACK, buyLabel, FREE_KIT_NAME, FREE_KIT_SUMMARY, KIT_PASS_NAME, KIT_PASS_ONCE_NOTE, KIT_PASS_SHARE, KIT_PASS_TAGLINE,
  KIT_PASS_TOLERANCE, kitOffers,
} from '../src/content/kits.ts';
import { decide, type Entitlement, type ManifestItem } from '../src/lib/server/kits/content-core.ts';
import { handleMessage, upgradeMessage, type McpDeps } from '../src/lib/server/kits/protocol.ts';
import { freeSkillConversion } from '../src/lib/server/kits/launch-core.ts';

const read = (f: string) => readFileSync(f, 'utf8');

// ---------- Names ----------
const pass = kitOffers.find((o) => o.pack === BUNDLE_PACK)!;
assert.equal(pass.name, 'Kit Pass');
assert.equal(KIT_PASS_NAME, 'Emruz Kit Pass', 'first mention and checkout use the full name');
assert.equal(pass.summary, KIT_PASS_TAGLINE);
assert.equal(KIT_PASS_TAGLINE, 'Every kit, including packs added later.');
assert.equal(KIT_PASS_ONCE_NOTE, 'Buy once, keeps working.');
assert.equal(buyLabel(pass, 'once'), 'Buy Emruz Kit Pass', 'checkout buttons use the full name');
assert.equal(buyLabel(pass, 'lifetime'), 'Buy Emruz Kit Pass with lifetime updates');
assert.equal(FREE_KIT_NAME, 'Free Kit');
assert.equal(FREE_KIT_SUMMARY, '2 to 3 skills from every kit, free with an account.');

// No page, email, receipt text or image label says "All kits" any more
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(tsx?|mts|svg|md)$/.test(n) ? [p] : [];
  });
}
for (const f of [...files('src'), ...files('public'), ...files('docs')]) {
  assert.doesNotMatch(read(f), /\bAll kits\b/, `${f} still says "All kits"`);
  assert.doesNotMatch(read(f), /\ball Emruz kits\b/i, `${f} still says "all Emruz kits"`);
}
// Free Kit is always capitalized in copy
for (const f of ['src/app/kits/page.tsx', 'src/app/terms/page.tsx', 'src/content/kits.ts']) {
  assert.doesNotMatch(read(f), /\bfree kit\b/, `${f}: Free Kit is capitalized`);
}

// ---------- Kit Pass price rule: about 60% of the sum of the pack prices ----------
const packs = kitOffers.filter((o) => o.pack !== BUNDLE_PACK);
for (const plan of ['once', 'upgrade', 'month', 'year'] as const) {
  const sum = packs.reduce((n, o) => n + o.prices[plan], 0);
  const share = pass.prices[plan] / sum;
  assert.ok(Math.abs(share - KIT_PASS_SHARE) <= KIT_PASS_TOLERANCE, `Kit Pass ${plan}: ${pass.prices[plan]} is ${Math.round(share * 100)}% of ${sum}; re-check the price`);
}

// ---------- /kits page ----------
const page = read('src/app/kits/page.tsx');
assert.match(page, /<h3 className="mt-1 text-lg font-bold">\{FREE_KIT_NAME\}<\/h3>/, 'one Free Kit card');
assert.match(page, /\{FREE_KIT_SUMMARY\}/);
assert.match(page, /In the \{FREE_KIT_NAME\}:<\/span> \{free\.join\(', '\)\}/, 'each pack card lists its free skills');
assert.match(page, /freeSkills\.set\(i\.pack/, 'free skills come from the release manifest, not a typed list');
assert.match(page, /\{KIT_PASS_ONCE_NOTE\} Every release/, 'lifetime row says it keeps working');
assert.match(page, /\{KIT_PASS_ONCE_NOTE\} Keeps/, 'buy-once row says it keeps working');
assert.match(page, /buy the kits you need or the \{KIT_PASS_NAME\}/, 'first mention on /kits is the full name');
assert.match(page, /Email\s+support is for paying customers/, 'support rule for Free Kit users');
assert.match(page, /id=\{`kit-\$\{offer\.pack\}`\}/, 'each kit card has an anchor for the upgrade link');
assert.match(read('src/app/terms/page.tsx'), /email support is for paying customers/);

// ---------- Free set per pack (emruz-kits access.yml) on a free account ----------
const FREE: Record<string, string[]> = {
  release: ['feature-test-plan', 'web-app-testing'],
  founder: ['founder-intake', 'founder-board-review'],
  marketing: ['brand-profile-extract', 'brand-identity-define', 'brand-voice-guide'],
  product: ['ux-intent', 'ux-review', 'ux-tells-check'],
};
const PAID: Record<string, string> = { release: 'web-app-security', founder: 'founder-pricing', marketing: 'deck-build', product: 'architecture-panel' };
const it = (name: string, pack: string, access: 'free' | 'pro'): ManifestItem =>
  ({ type: 'skill', name, group: pack, pack, access, description: name, path: `skills/${pack}/${name}`, requires: [], hash: 'sha256:x' }) as ManifestItem;
const items = [
  ...Object.entries(FREE).flatMap(([p, ns]) => ns.map((n) => it(n, p, 'free'))),
  ...Object.entries(PAID).map(([p, n]) => it(n, p, 'pro')),
];
let ents: Entitlement[] = [];
const latest = 'v2026.12.6';
const deps: McpDeps = {
  serverVersion: 't',
  storeUrl: 'https://emruz.test/kits',
  catalog: async () => ({ latest, items }),
  decide: (i, l) => decide(i, ents, l),
  readSkill: async (i) => ({ text: `# ${i.name}`, files: [] }),
  readFile: async () => null,
  packTitle: (p) => (p === 'all' ? 'Emruz Kit Pass' : `Emruz ${p[0].toUpperCase()}${p.slice(1)} Kit`),
  audit: async () => {},
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- loosely shaped JSON-RPC results
const tool = async (name: string, args: Record<string, unknown>): Promise<any> =>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ((await handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, deps)) as any).result;

for (const [p, names] of Object.entries(FREE)) {
  assert.ok(names.length >= 2 && names.length <= 3, `${p}: 2 to 3 free skills`);
  for (const n of names) assert.equal((await tool('get_skill', { name: n })).content[0].text, `# ${n}`, `free account runs ${n}`);
}
for (const [p, n] of Object.entries(PAID)) {
  const r = await tool('get_skill', { name: n });
  assert.equal(r.isError, undefined, `${n}: upgrade message, not an error`);
  assert.equal(r.structuredContent.upgrade.pack, p);
  assert.match(r.content[0].text, new RegExp(`${n} is a paid skill in the Emruz ${p[0].toUpperCase()}${p.slice(1)} Kit`));
  assert.match(r.content[0].text, new RegExp(`https://emruz\\.test/kits#kit-${p}`), 'links the kit');
  assert.match(r.content[0].text, /Emruz Kit Pass for every kit, including packs added later, at https:\/\/emruz\.test\/kits#bundle/, 'names the Kit Pass with a link');
  assert.match(r.content[0].text, /Free Kit skills keep working/);
}
const files2 = await tool('get_skill_file', { name: 'architecture-panel', path: 'SKILL.md' });
assert.ok(files2.structuredContent.upgrade, 'supporting files of a paid skill get the same message');
ents = [{ pack: 'all', throughRef: null }];
assert.equal((await tool('get_skill', { name: 'architecture-panel' })).content[0].text, '# architecture-panel', 'Kit Pass serves every pack');
assert.deepEqual(upgradeMessage({ name: 'x', pack: 'founder' }, deps).structuredContent.upgrade.kitUrl, 'https://emruz.test/kits#kit-founder');

// ---------- Free-to-paid conversion per free skill ----------
const d = (s: string) => new Date(`2026-12-${s}T00:00:00Z`);
const conv = freeSkillConversion(
  [{ name: 'web-app-testing', pack: 'release' }, { name: 'ux-review', pack: 'product' }, { name: 'brand-voice-guide', pack: 'marketing' }],
  [
    { accountId: 'a', email: 'a@x.test', skill: 'web-app-testing', at: d('01') },
    { accountId: 'b', email: 'b@x.test', skill: 'web-app-testing', at: d('02') },
    { accountId: 'c', email: 'c@x.test', skill: 'web-app-testing', at: d('05') },
    { accountId: 'e', email: 'e@emruz.com', skill: 'web-app-testing', at: d('01') },
    { accountId: 'a', email: 'a@x.test', skill: 'ux-review', at: d('03') },
    { accountId: 'a', email: 'a@x.test', skill: 'not-free', at: d('01') },
  ],
  [
    { accountId: 'a', pack: 'founder', at: d('04') },
    { accountId: 'b', pack: 'all', at: d('06') },
    { accountId: 'c', pack: 'release', at: d('03') },
    { accountId: 'e', pack: 'release', at: d('02') },
  ],
  (email) => email.endsWith('@emruz.com'),
);
const row = (s: string) => conv.find((r) => r.skill === s)!;
assert.deepEqual(row('web-app-testing'), { skill: 'web-app-testing', pack: 'release', started: 2, paid: 2, samePack: 1, rate: 100 },
  'c bought before its first call and emruz.com is left out; b bought the Kit Pass');
assert.deepEqual(row('ux-review'), { skill: 'ux-review', pack: 'product', started: 1, paid: 1, samePack: 0, rate: 100 });
assert.deepEqual(row('brand-voice-guide'), { skill: 'brand-voice-guide', pack: 'marketing', started: 0, paid: 0, samePack: 0, rate: null }, 'unused free skills show zeros');
assert.equal(conv.length, 3, 'only free skills are listed');
assert.equal(conv[0].skill, 'web-app-testing', 'most started first');

const admin = read('src/app/admin/kits/page.tsx');
assert.match(admin, /Free Kit to paid, by skill/, 'admin shows conversion per free skill');
assert.match(read('src/lib/server/kits/launch.ts'), /kind = 'content_read'/);

console.log('kits pass tests passed');
