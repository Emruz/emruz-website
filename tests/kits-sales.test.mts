// Emruz kit pack sales (#68, #164): lookup keys, holdings and what an account may buy.
// Run: node --conditions=react-server --experimental-strip-types tests/kits-sales.test.mts
import assert from 'node:assert/strict';
import {
  canBuy, heldAtRelease, holding, isKitPlan, kindFor, lifetimeOpen, lookupKey, sellablePacks, subscriptionEnded, type OwnedEntitlement,
} from '../src/lib/server/kits/sales-core.ts';
import { decide } from '../src/lib/server/kits/content-core.ts';
import { kitOffers } from '../src/content/kits.ts';

const packs = ['release', 'founder', 'marketing', 'product'];
const latest = 'v2026.11.5';
const old = 'v2026.11.3';

// ---------- Plans and keys ----------
assert.equal(lookupKey('marketing', 'month'), 'kits_marketing_month');
assert.equal(lookupKey('all', 'lifetime'), 'kits_all_lifetime');
assert.ok(!isKitPlan('upgrade'), 'no upgrade plan (#164)');
assert.ok(isKitPlan('once') && isKitPlan('year'));
assert.ok(isKitPlan('lifetime'));
assert.ok(!isKitPlan('forever') && !isKitPlan(''));
assert.equal(kindFor('month'), 'subscription');
assert.equal(kindFor('year'), 'subscription');
assert.deepEqual(sellablePacks(packs), ['release', 'founder', 'marketing', 'product', 'all']);
assert.equal(lookupKey('product', 'once'), 'kits_product_once');
assert.equal(lookupKey('product', 'year'), 'kits_product_year');

// ---------- Holdings ----------
assert.deepEqual(holding('release', [], latest), { state: 'none' });
assert.deepEqual(holding('release', [{ pack: 'release', throughRef: null }], latest), { state: 'latest' }, 'subscription');
assert.deepEqual(holding('release', [{ pack: 'release', throughRef: latest }], latest), { state: 'latest' }, 'bought at latest');
assert.deepEqual(holding('release', [{ pack: 'all', throughRef: null }], latest), { state: 'latest' }, 'bundle subscription covers a pack');
assert.deepEqual(holding('release', [{ pack: 'release', throughRef: old }], latest), { state: 'held', ref: old, own: true });
assert.deepEqual(
  holding('release', [{ pack: 'all', throughRef: old }], latest),
  { state: 'held', ref: old, own: false },
  'an old bundle covers the single pack but is not its own purchase',
);
assert.deepEqual(holding('all', [{ pack: 'all', throughRef: old }], latest), { state: 'held', ref: old, own: true });
assert.deepEqual(holding('all', [{ pack: 'release', throughRef: null }], latest), { state: 'none' }, 'one pack is not the bundle');
assert.deepEqual(
  holding('release', [{ pack: 'release', throughRef: 'v2026.11.1' }, { pack: 'release', throughRef: old }], latest),
  { state: 'held', ref: old, own: true },
  'newest held release wins',
);

// ---------- What may be bought ----------
const none: OwnedEntitlement[] = [];
for (const plan of ['once', 'month', 'year'] as const) assert.deepEqual(canBuy('marketing', plan, none, latest, packs), { ok: true });
assert.deepEqual(canBuy('all', 'once', none, latest, packs), { ok: true });
assert.deepEqual(canBuy('design', 'once', none, latest, packs), { ok: false, reason: 'unknown_pack' });

const heldOld = [{ pack: 'release', throughRef: old }];
assert.deepEqual(canBuy('release', 'once', heldOld, latest, packs), { ok: true }, 'an older release is bought again at the full price (#164)');
assert.deepEqual(canBuy('release', 'month', heldOld, latest, packs), { ok: true }, 'may switch to a subscription');

const sub = [{ pack: 'release', throughRef: null }];
for (const plan of ['once', 'month', 'year'] as const) assert.equal(canBuy('release', plan, sub, latest, packs).ok, false);
assert.deepEqual(canBuy('all', 'once', sub, latest, packs), { ok: true }, 'a kit owner pays the full Kit Pass price, no credit (#164)');
assert.deepEqual(canBuy('all', 'once', heldOld, latest, packs), { ok: true });
assert.deepEqual(canBuy('founder', 'once', sub, latest, packs), { ok: true }, 'other packs still on sale');

// Product Kit (#81): every plan on sale, and the bundle covers it
for (const plan of ['once', 'month', 'year'] as const) assert.deepEqual(canBuy('product', plan, none, latest, packs), { ok: true });
assert.deepEqual(canBuy('product', 'lifetime', none, latest, packs, true), { ok: false, reason: 'unknown_pack' }, 'lifetime is bundle only');
assert.deepEqual(holding('product', [{ pack: 'all', throughRef: null }], latest), { state: 'latest' }, 'bundle holders get the Product Kit');

const bundleOld = [{ pack: 'all', throughRef: old }];
assert.deepEqual(canBuy('all', 'once', bundleOld, latest, packs), { ok: true }, 'an old Kit Pass is bought again at the full price');
assert.deepEqual(canBuy('release', 'once', bundleOld, latest, packs), { ok: true }, 'may buy one pack at latest on top of an old bundle');

// ---------- Access follows purchases ----------
const skill = { pack: 'marketing', access: 'pro' as const };
assert.deepEqual(decide(skill, [{ pack: 'marketing', throughRef: latest }], latest), { allowed: true, ref: latest });
assert.deepEqual(decide({ pack: 'release', access: 'pro' }, [{ pack: 'marketing', throughRef: latest }], latest), { allowed: false, reason: 'paid' },
  'Marketing buyer gets nothing paid from other packs');
assert.deepEqual(decide({ pack: 'release', access: 'free' }, [{ pack: 'marketing', throughRef: latest }], latest), { allowed: true, ref: latest });
assert.deepEqual(decide(skill, [{ pack: 'all', throughRef: null }], latest), { allowed: true, ref: latest }, 'bundle gets everything');
assert.deepEqual(decide(skill, [{ pack: 'marketing', throughRef: old }, { pack: 'marketing', throughRef: latest }], latest), { allowed: true, ref: latest },
  'a second purchase at a newer release is served');

// ---------- Founding lifetime offer ----------
assert.equal(kindFor('lifetime'), 'lifetime');
assert.ok(heldAtRelease('once'));
assert.ok(!heldAtRelease('lifetime') && !heldAtRelease('month'), 'lifetime follows new releases');
const day = new Date('2026-12-01T10:00:00Z');
assert.ok(lifetimeOpen('2026-12-01', 0, 50, day), 'open through the last day');
assert.ok(!lifetimeOpen('2026-11-30', 0, 50, day), 'closed after the date');
assert.ok(!lifetimeOpen('2026-12-31', 50, 50, day), 'closed at the cap');
assert.ok(lifetimeOpen('2026-12-31', 49, 50, day));
assert.ok(!lifetimeOpen(null, 0, 50, day) && !lifetimeOpen('soon', 0, 50, day), 'no date, no offer');
assert.deepEqual(canBuy('all', 'lifetime', none, latest, packs, true), { ok: true });
assert.deepEqual(canBuy('all', 'lifetime', none, latest, packs, false), { ok: false, reason: 'lifetime_closed' });
assert.deepEqual(canBuy('release', 'lifetime', none, latest, packs, true), { ok: false, reason: 'unknown_pack' }, 'bundle only');
assert.deepEqual(canBuy('all', 'lifetime', [{ pack: 'all', throughRef: null, kind: 'subscription' }], latest, packs, true), { ok: true },
  'a subscriber may move to lifetime');
assert.deepEqual(canBuy('all', 'lifetime', [{ pack: 'all', throughRef: null, kind: 'lifetime' }], latest, packs, true), { ok: false, reason: 'owned' });
assert.deepEqual(canBuy('all', 'lifetime', [{ pack: 'all', throughRef: old, kind: 'once' }], latest, packs, true), { ok: true },
  'an old one-time bundle may move to lifetime');
assert.deepEqual(decide(skill, [{ pack: 'all', throughRef: null }], latest), { allowed: true, ref: latest }, 'lifetime gets the latest release');

// ---------- Subscription end ----------
assert.ok(subscriptionEnded('canceled') && subscriptionEnded('unpaid') && subscriptionEnded('incomplete_expired'));
assert.ok(!subscriptionEnded('active') && !subscriptionEnded('past_due') && !subscriptionEnded('trialing'));

// ---------- Page prices match the Stripe prices (#164, emruz-kits#101) ----------
assert.deepEqual(
  Object.fromEntries(kitOffers.map((o) => [o.pack, o.prices])),
  {
    release: { once: 79, month: 10, year: 99 },
    founder: { once: 79, month: 10, year: 99 },
    marketing: { once: 79, month: 10, year: 99 },
    product: { once: 79, month: 10, year: 99 },
    all: { once: 199, month: 25, year: 249, lifetime: 699 },
  },
);
for (const o of kitOffers) {
  assert.ok(o.prices.year < o.prices.month * 12, `${o.pack}: annual is discounted`);
  assert.ok(!('upgrade' in o.prices), `${o.pack}: no upgrade price`);
}
const single = kitOffers.filter((o) => o.pack !== 'all');
const bundle = kitOffers.find((o) => o.pack === 'all')!;
for (const plan of ['once', 'month', 'year'] as const) {
  assert.ok(bundle.prices[plan] < single.reduce((n, o) => n + o.prices[plan], 0), `Kit Pass ${plan} costs less than the four kits`);
}

// ---------- Checkout text: guarantee everywhere, lifetime terms before payment (#164) ----------
const { checkoutText, KITS_GUARANTEE, lifetimeTerms } = await import('../src/content/kits.ts');
assert.equal(checkoutText('once', null, 3), KITS_GUARANTEE);
assert.equal(checkoutText('month', null, 3), KITS_GUARANTEE);
const life = checkoutText('lifetime', 'Your founder place is held.', 3);
assert.ok(life.startsWith('Your founder place is held. Founder lifetime:'));
for (const t of lifetimeTerms(3)) assert.ok(life.includes(t), `lifetime checkout says: ${t}`);
assert.ok(life.endsWith(KITS_GUARANTEE));
assert.ok(life.length <= 1200, 'fits Stripe custom_text');
assert.match(lifetimeTerms(3).join(' '), /packs added later/);
assert.match(lifetimeTerms(3).join(' '), /one person, with up to 3 connected apps/);
assert.match(lifetimeTerms(1).join(' '), /up to 1 connected app at a time/);
assert.match(lifetimeTerms(3).join(' '), /best-effort/);
assert.match(lifetimeTerms(3).join(' '), /support ends\. No refund/);

console.log('kits-sales ok');

// ---------- Pack copy: cloud group in Product, legal group in Release (#178) ----------
{
  const release = kitOffers.find((o) => o.pack === 'release')!;
  const product = kitOffers.find((o) => o.pack === 'product')!;
  assert.match(product.summary, /cloud hosting assessment/i, 'Product summary names the cloud group');
  assert.ok(product.covers.some((c) => /^Cloud hosting assessment/.test(c)), 'Product covers the cloud group');
  assert.ok(release.covers.some((c) => /^Terms review/.test(c) && /auto-renewal/.test(c) && /lifetime plans/.test(c)), 'Release covers terms review');
  assert.ok(release.covers.some((c) => /legal questions/.test(c) && /lawyer/.test(c)), 'Release covers legal answers');
  for (const o of kitOffers) {
    for (const t of [o.summary, ...o.covers]) assert.doesNotMatch(t, /legal advice/i, `${o.pack}: never called legal advice`);
  }
}
