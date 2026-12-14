// Public pages read from snapshots, not the database (#179), and every writer drops them.
// Run: node --conditions=react-server --experimental-strip-types tests/public-data.test.mts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reviveDates } from '../src/lib/server/snapshot-core.ts';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const flat = (s: string) => s.replace(/\s+/g, ' ');

// ---------- Dates survive the snapshot ----------
{
  const at = '2026-12-20T12:00:00.000Z';
  type Row = { charge_at: Date; published_on: Date; name: string; n: number; nested: { sent_at: Date } };
  const r = reviveDates(JSON.parse(JSON.stringify([{ charge_at: new Date(at), published_on: new Date(at), name: '2026-12-20T12:00:00Z', n: 1, nested: { sent_at: at } }]))) as Row[];
  assert.ok(r[0].charge_at instanceof Date && r[0].charge_at.toISOString() === at);
  assert.ok(r[0].published_on instanceof Date);
  assert.equal(r[0].name, '2026-12-20T12:00:00Z', 'only *_at and *_on fields');
  assert.ok(r[0].nested.sent_at instanceof Date);
  assert.equal(reviveDates(null), null);
}

// ---------- Public pages use the snapshots ----------
const pages: Record<string, { uses: RegExp[]; never: RegExp[] }> = {
  'src/app/motiv/page.tsx': { uses: [/publicMotivLifetime\(\)/], never: [/motivLifetimeOffer/] },
  'src/app/kits/page.tsx': { uses: [/publicKitsLifetime\(\)/], never: [/\blifetimeOffer\(/] },
  'src/app/motiv/brain/page.tsx': { uses: [/publicOfferView\(PRODUCT\)/, /publicUpdates\(PRODUCT\)/], never: [/\bofferView\(/, /\bupdates\(PRODUCT/] },
  'src/app/suite/page.tsx': { uses: [/publicOfferView\(SUITE_PRODUCT\)/], never: [/\bofferView\(/] },
  'src/app/insights/page.tsx': { uses: [/publicInsights\(\)/], never: [/publishedInsights/] },
  'src/app/insights/[slug]/page.tsx': { uses: [/publicInsight\(slug\)\) \?\? \(admin \? await getInsight\(slug\) : null\)/, /publicInsights\(4\)/], never: [/publishedInsights/] },
};
for (const [p, { uses, never }] of Object.entries(pages)) {
  const s = flat(read(p));
  for (const re of uses) assert.match(s, re, `${p} reads ${re}`);
  for (const re of never) assert.doesNotMatch(s, re, `${p} doesn't read the database for ${re}`);
}
// Checkout and the webhook still read the database
assert.match(read('src/app/api/motiv/checkout/route.ts'), /motivLifetimeOffer\(\)/);
assert.match(read('src/app/api/kits/checkout/route.ts'), /lifetimeOffer\(\)/);
assert.match(read('src/lib/server/launch/offer.ts'), /const v = await offerView\(product\);/, 'reservations check the database');

// ---------- Writers drop the snapshots ----------
const drops: [string, RegExp][] = [
  ['src/app/api/stripe/webhook/route.ts', /await dropPublic\(SALES, OFFERS\);\s*return NextResponse\.json\(\{ received: true \}\)/],
  ['src/app/admin/launch/actions.ts', /function back\([^)]*\): never \{\s*\/\/[^\n]*\n\s*after\(\(\) => dropPublic\(OFFERS, UPDATES\)\);/],
  ['src/app/admin/motiv/actions.ts', /after\(\(\) => dropPublic\(SALES\)\)/],
  ['src/app/admin/kits/actions.ts', /after\(\(\) => dropPublic\(SALES\)\)/],
  ['src/app/admin/insights/actions.ts', /after\(\(\) => dropPublic\(INSIGHTS\)\)/],
  ['src/lib/server/launch/offer.ts', /await detachCard\(r\.stripe_payment_method_id\);\s*\/\/[^\n]*\n\s*await dropPublic\(OFFERS\);/],
  ['src/lib/server/launch/tick.ts', /placesChanged: \(\) => dropPublic\(OFFERS\)/],
  ['src/lib/server/settings.ts', /await dropSnapshot\(SNAPSHOT\)/],
];
for (const [p, re] of drops) assert.match(read(p), re, `${p} drops its snapshot`);

console.log('public-data: ok');
