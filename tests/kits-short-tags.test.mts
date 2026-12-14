// Kits release tags in both forms (#185): vYY.MM.N since emruz-kits #116, vYYYY.MM.N before.
// A two-digit year is 20YY, so v26.12.9 sorts above v2026.12.8.
// Run: node --conditions=react-server --experimental-strip-types tests/kits-short-tags.test.mts
import assert from 'node:assert/strict';
import { compareRefs, decide, isRef, publishedRefs } from '../src/lib/server/kits/content-core.ts';
import { holding } from '../src/lib/server/kits/sales-core.ts';
import { releaseCyclesSince } from '../src/lib/server/kits/launch-core.ts';
import { checkSetting, settingDef } from '../src/lib/server/settings-core.ts';

// ---------- Parsing ----------
for (const t of ['v26.12.9', 'v26.1.1', 'v2026.12.8', 'v27.01.10']) assert.ok(isRef(t), `${t} is a release tag`);
for (const t of ['v6.12.9', 'v026.12.9', 'v26.12', '26.12.9', 'v26.123.1', 'v20261.12.1']) assert.ok(!isRef(t), `${t} is not`);

// ---------- Ordering across both forms ----------
assert.ok(compareRefs('v26.12.9', 'v2026.12.8') > 0);
assert.ok(compareRefs('v2026.12.8', 'v26.12.9') < 0);
assert.equal(compareRefs('v26.12.8', 'v2026.12.8'), 0, 'same release in either form');
assert.ok(compareRefs('v27.1.1', 'v2026.12.99') > 0);
assert.ok(compareRefs('v26.12.10', 'v26.12.9') > 0, 'numeric, not text, order');

const rel = (tag_name: string) => ({ tag_name, draft: false, prerelease: false });
assert.equal(publishedRefs([rel('v26.12.8'), rel('v2026.12.8'), rel('v26.12.9')])[0], 'v26.12.9', 'Done when: v26.12.9 first');
assert.deepEqual(publishedRefs([rel('v2026.12.7'), rel('v26.12.9'), rel('v2026.11.5')]), ['v26.12.9', 'v2026.12.7', 'v2026.11.5']);

// ---------- Entitlements bought on an old-form tag ----------
const pro = { pack: 'release', access: 'pro' as const };
assert.deepEqual(decide(pro, [{ pack: 'release', throughRef: 'v2026.12.8' }], 'v26.12.9'), { allowed: true, ref: 'v2026.12.8' }, 'held at the old-form release');
assert.deepEqual(decide(pro, [{ pack: 'release', throughRef: 'v2026.12.8' }], 'v26.12.8'), { allowed: true, ref: 'v26.12.8' }, 'same release counts as latest');
assert.deepEqual(holding('release', [{ pack: 'release', throughRef: 'v2026.12.8' }], 'v26.12.8'), { state: 'latest' });
assert.deepEqual(holding('release', [{ pack: 'release', throughRef: 'v2026.12.8' }], 'v26.12.9'), { state: 'held', ref: 'v2026.12.8', own: true });

// ---------- Release cycles ----------
assert.equal(releaseCyclesSince('2026-12-01', ['v26.12.9', 'v2026.12.8']), 0, 'launch month, either form');
assert.equal(releaseCyclesSince('2026-12-01', ['v27.1.1', 'v2027.01.2', 'v27.2.1']), 2, 'both forms count by month');

// ---------- Release hold on /admin/settings ----------
const hold = settingDef('skills_ref')!;
assert.deepEqual(checkSetting(hold, 'v26.12.8'), { ok: true, value: 'v26.12.8' }, 'Done when: short form saves');
assert.deepEqual(checkSetting(hold, 'v2026.12.8'), { ok: true, value: 'v2026.12.8' }, 'Done when: long form saves');
const bad = checkSetting(hold, 'latest');
assert.ok(!bad.ok && bad.error.includes('v26.12.9'), 'example is v26.12.9');
const kb = checkSetting(settingDef('kb_hold')!, 'main');
assert.ok(!kb.ok && kb.error.includes('v2026.12.1'), 'kb hold keeps its own tag form');

console.log('kits short tags: ok');
