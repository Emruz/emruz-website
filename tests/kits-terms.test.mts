// Kits terms (#132): /terms has a kits section that backs what /kits promises. Run: npm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const terms = readFileSync('src/app/terms/page.tsx', 'utf8');
const kits = readFileSync('src/app/kits/page.tsx', 'utf8');

const start = terms.indexOf('<h2 id="kits">');
const end = terms.indexOf('<h2>', start + 1);
assert.ok(start > 0 && end > start, '/terms has a section with id="kits"');
const section = terms.slice(start, end);

for (const [re, what] of [
  [/One-time purchase/, 'one-time purchase'],
  [/To get later releases,\s+subscribe/, 'later releases come with a subscription (#164)'],
  [/doesn&apos;t count toward the price of the Emruz Kit Pass/, 'no kit-to-bundle credit (#164)'],
  [/Stripe charges or credits the difference/, 'subscribers switch plans with proration (#164)'],
  [/for one person\. It can be used from a limited number of connected apps/, 'lifetime per person, app cap (#164)'],
  [/best-effort basis/, 'lifetime support is best effort (#164)'],
  [/support ends,\s+and no refund is due/, 'lifetime end of life, no refund (#164)'],
  [/renews automatically/, 'subscription renewal'],
  [/end\s+of the period you paid for/, 'access to the end of the paid period'],
  [/Free skills keep working/, 'free skills keep working'],
  [/every release of every pack while\s+Emruz offers the kits, including packs added after you buy/, 'founder lifetime scope, later packs included'],
  [/founder offer with limited places/, 'founder lifetime is limited (#138)'],
  [/one person/i, 'one person per purchase'],
  [/14-day\s+money-back guarantee/, '14-day guarantee on every purchase (#164)'],
  [/12 months&apos; written notice/, '12 months notice before end of service'],
  [/download of the skill files for every release they own/, 'download before shutdown'],
  [/stops trading/, 'notice if Emruz stops trading'],
  [/not legal, compliance or security advice/, 'not advice'],
] as const) {
  assert.match(section, re, `kits terms cover ${what}`);
}

// US spelling and no em dashes in the new section
assert.doesNotMatch(section, /licence/i, 'kits terms use "license"');
assert.doesNotMatch(section, /—/, 'kits terms have no em dash');

// /kits links to the kits terms from the buy line and the FAQ, and its promises match
assert.ok((kits.match(/href="\/terms#kits"/g) ?? []).length >= 2, '/kits links to /terms#kits from the buy line and FAQ');
assert.match(kits, /14-day money-back guarantee/);
assert.doesNotMatch(section, /upgrade/i, 'no upgrade plan in the kits terms (#164)');
assert.match(kits, /12 months&apos; notice and a download of every release you\s+own/);
assert.match(kits, /Each purchase is for one person/);

// Disclaimers and the liability cap cover the kits (owner decision 2026-12-05: total paid in the last 6 months)
assert.match(terms, /The site, Motiv and the kits are provided/);
assert.match(terms, /the kits is limited to the total amount you paid us in the 6 months before the claim/);
assert.match(kits, /including packs added later/, '/kits says the lifetime includes later packs');
