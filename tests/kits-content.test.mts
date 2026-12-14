// Emruz kits content and MCP protocol (#67): release choice, manifest checks,
// the tarball reader, entitlement decisions on every call, and the JSON-RPC handler.
// Run: node --conditions=react-server --experimental-strip-types tests/kits-content.test.mts
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import {
  asText, compareRefs, decide, isRef, parseSums, publishedRefs, readTarGz, sha256, skillFiles, validateManifest,
  type Bundle, type Entitlement, type ManifestItem,
} from '../src/lib/server/kits/content-core.ts';
import { handleMessage, type McpDeps } from '../src/lib/server/kits/protocol.ts';

// ---------- Release tags ----------
assert.ok(isRef('v2026.11.5'));
assert.ok(!isRef('v2026.11'), 'needs three parts');
assert.ok(!isRef('2026.11.5'));
assert.ok(compareRefs('v2026.11.10', 'v2026.11.9') > 0, 'numeric, not text, order');
assert.ok(compareRefs('v2027.1.1', 'v2026.12.9') > 0);
assert.deepEqual(
  publishedRefs([
    { tag_name: 'v2026.11.4', draft: false, prerelease: false },
    { tag_name: 'v2026.11.6', draft: true, prerelease: false },
    { tag_name: 'v2026.11.7', draft: false, prerelease: true },
    { tag_name: 'v2026.11.10', draft: false, prerelease: false },
    { tag_name: 'nightly', draft: false, prerelease: false },
  ]),
  ['v2026.11.10', 'v2026.11.4'],
  'drafts, pre-releases and odd tags are ignored; newest first',
);

// ---------- Manifest ----------
const item = (name: string, pack: string, access: 'free' | 'pro' | 'full', group = 'testing') => ({
  type: 'skill', name, group, pack, access, description: `${name} description`, path: `skills/${group}/${name}`, hash: 'sha256:x',
});
const manifest = {
  format: 'emruz-content-manifest/1',
  source: 'emruz-kits',
  repository: 'Emruz/emruz-kits',
  packs: ['release', 'founder', 'marketing', 'product'],
  items: [item('testing-kit', 'release', 'free'), item('web-app-security', 'release', 'pro', 'security'), item('founder-kit', 'founder', 'full', 'founder'), item('marketing-kit', 'marketing', 'pro', 'marketing'), item('architecture-panel', 'product', 'pro', 'architecture')],
};
assert.ok(validateManifest(manifest).ok);
{
  // Paid skills are "pro" (#169); "full" from older releases is read as "pro"
  const v = validateManifest(manifest);
  assert.ok(v.ok);
  assert.deepEqual(v.manifest.items.map((i) => i.access), ['free', 'pro', 'pro', 'pro', 'pro'], 'full is read as pro');
  const allFull = validateManifest({ ...manifest, items: manifest.items.map((i) => ({ ...i, access: i.access === 'free' ? 'free' : 'full' })) });
  assert.ok(allFull.ok && allFull.manifest.items.every((i) => i.access !== ('full' as string)), 'an older all-full release still validates');
}
const problem = (m: unknown) => { const v = validateManifest(m); return v.ok ? null : v.problem; };
assert.match(problem({ ...manifest, source: 'claude-skills' })!, /source/, 'old claude-skills releases are rejected');
assert.match(problem({ ...manifest, items: [{ ...manifest.items[0], pack: undefined }] })!, /pack/, 'every item needs a pack');
assert.match(problem({ ...manifest, items: [{ ...manifest.items[0], pack: 'enterprise' }] })!, /pack/, 'pack must be listed');
assert.match(problem({ ...manifest, items: [{ ...manifest.items[0], path: '../../etc' }] })!, /path/);
assert.match(problem({ ...manifest, items: [manifest.items[0], manifest.items[0]] })!, /duplicate/);
assert.match(problem({ ...manifest, items: [manifest.items[0], { ...manifest.items[0], name: 'free-copy', access: 'free' }] })!, /duplicate path/,
  'two items cannot share a folder (#68 review inj-1)');
assert.match(problem({ ...manifest, packs: ['all', 'release'] })!, /reserved/);
assert.match(problem({ ...manifest, format: 'other/1' })!, /format/);
assert.match(problem({ ...manifest, items: [{ ...manifest.items[0], access: 'enterprise' }] })!, /access/, 'unknown access levels are rejected');
assert.match(problem({ ...manifest, items: [{ ...manifest.items[0], access: undefined }] })!, /access/);

// requires (#152): skill names in the same manifest; a bad list is dropped with a warning, not a rejected release
{
  const withReq = (r: unknown) => ({ ...manifest, items: manifest.items.map((i) => (i.name === 'marketing-kit' ? { ...i, requires: r } : i)) });
  const reqOf = (m: unknown) => { const v = validateManifest(m); assert.ok(v.ok); return { requires: v.manifest.items.find((i) => i.name === 'marketing-kit')!.requires, warnings: v.warnings }; };
  assert.deepEqual(reqOf(withReq(['testing-kit', 'founder-kit'])), { requires: ['testing-kit', 'founder-kit'], warnings: [] }, 'field present');
  assert.deepEqual(reqOf(manifest), { requires: [], warnings: [] }, 'field absent means []');
  assert.ok(validateManifest(manifest).ok && (validateManifest(manifest) as { manifest: { items: { requires: string[] }[] } }).manifest.items.every((i) => i.requires.length === 0), 'a manifest without requires behaves as today');
  assert.deepEqual(reqOf(withReq(['testing-kit', 'testing-kit'])).requires, ['testing-kit'], 'repeats collapse');
  const unknown = reqOf(withReq(['testing-kit', 'no-such-skill']));
  assert.deepEqual(unknown.requires, [], 'unknown name drops the field');
  assert.match(unknown.warnings[0], /marketing-kit: requires names no-such-skill.*dropped/);
  const self = reqOf(withReq(['marketing-kit']));
  assert.deepEqual(self.requires, [], 'a skill cannot require itself');
  assert.equal(self.warnings.length, 1);
  for (const bad of ['testing-kit', { name: 'testing-kit' }, null, 3]) {
    const r = reqOf(withReq(bad));
    assert.deepEqual(r.requires, [], `non-array ${JSON.stringify(bad)} drops the field`);
    assert.match(r.warnings[0], /not a list/);
  }
  const badName = reqOf(withReq(['Testing Kit', 7]));
  assert.deepEqual(badName.requires, []);
  assert.match(badName.warnings[0], /bad name/);
  assert.equal(reqOf(withReq(['no-such-skill'])).warnings.length, 1, 'other items are untouched');
}

// ---------- Tarball and checksums ----------
function tarEntry(name: string, body: string | Buffer, type = '0'): Buffer {
  const data = Buffer.isBuffer(body) ? body : Buffer.from(body);
  const h = Buffer.alloc(512);
  h.write(name.slice(0, 100), 0);
  h.write('0000644\0', 100);
  h.write(data.length.toString(8).padStart(11, '0') + '\0', 124);
  h.write(type, 156);
  h.write('ustar\0', 257);
  return Buffer.concat([h, data, Buffer.alloc((512 - (data.length % 512)) % 512)]);
}
const long = `emruz-kits-v2026.11.5/skills/testing/testing-kit/${'deep/'.repeat(20)}notes.md`;
const tar = Buffer.concat([
  tarEntry('emruz-kits-v2026.11.5/', '', '5'),
  tarEntry('emruz-kits-v2026.11.5/manifest.json', JSON.stringify(manifest)),
  ...manifest.items.map((i) => tarEntry(`emruz-kits-v2026.11.5/${i.path}/SKILL.md`, `# ${i.name}\n`)),
  tarEntry('emruz-kits-v2026.11.5/skills/testing/testing-kit/lanes/one.md', 'lane one'),
  tarEntry('././@LongLink', long, 'L'),
  tarEntry('ignored', 'deep notes'),
  tarEntry('emruz-kits-v2026.11.5/../escape.md', 'nope'),
  tarEntry('emruz-kits-v2026.11.5/skills/testing/testing-kit/bin.dat', Buffer.from([0, 1, 2])),
  Buffer.alloc(1024),
]);
const gz = zlib.gzipSync(tar);
const files = readTarGz(gz);
assert.equal(files.get('manifest.json')?.toString(), JSON.stringify(manifest), 'top folder stripped');
assert.equal(files.get('skills/testing/testing-kit/SKILL.md')?.toString(), '# testing-kit\n');
assert.equal(files.get(long.split('/').slice(1).join('/'))?.toString(), 'deep notes', 'GNU long names');
assert.ok(![...files.keys()].some((k) => k.includes('..')), 'path traversal dropped');
assert.equal(asText(files.get('skills/testing/testing-kit/bin.dat')), null, 'binary files are not served');
const sums = parseSums(`${sha256(gz)}  emruz-kits-v2026.11.5.tar.gz\n`);
assert.equal(sums.get('emruz-kits-v2026.11.5.tar.gz'), sha256(gz));
const bundle: Bundle = { ref: 'v2026.11.5', manifest: validateManifest(manifest).ok ? (validateManifest(manifest) as { manifest: Bundle['manifest'] }).manifest : (null as never), files };
const testingKit = bundle.manifest.items.find((i) => i.name === 'testing-kit')!;
assert.deepEqual(skillFiles(bundle, testingKit).filter((f) => !f.startsWith('deep/')), ['lanes/one.md'], 'binary files are not listed');

// ---------- Access decisions ----------
const free = { pack: 'release', access: 'free' as const };
const paidRelease = { pack: 'release', access: 'pro' as const };
const paidMarketing = { pack: 'marketing', access: 'pro' as const };
const latest = 'v2026.12.1';
assert.deepEqual(decide(free, [], latest), { allowed: true, ref: latest }, 'free skills for any signed-in account');
assert.deepEqual(decide(paidRelease, [], latest), { allowed: false, reason: 'paid' });
const onlyMarketing: Entitlement[] = [{ pack: 'marketing', throughRef: null }];
assert.equal(decide(paidMarketing, onlyMarketing, latest).allowed, true, 'marketing buyer gets marketing');
assert.equal(decide(paidRelease, onlyMarketing, latest).allowed, false, '...and nothing else paid');
assert.equal(decide(paidRelease, [{ pack: 'all', throughRef: null }], latest).allowed, true, 'all kits');
assert.deepEqual(decide(paidRelease, [{ pack: 'release', throughRef: 'v2026.11.5' }], latest), { allowed: true, ref: 'v2026.11.5' }, 'held at the bought release');
assert.deepEqual(decide(paidRelease, [{ pack: 'release', throughRef: 'v2026.11.5' }, { pack: 'release', throughRef: 'v2026.11.9' }], latest), { allowed: true, ref: 'v2026.11.9' }, 'newest held release wins');
assert.deepEqual(decide(paidRelease, [{ pack: 'release', throughRef: 'v2027.1.1' }], latest), { allowed: true, ref: latest }, 'never newer than latest');

// ---------- MCP protocol ----------
let ents: Entitlement[] = [];
const audits: string[] = [];
const deps: McpDeps = {
  serverVersion: '1.0.0',
  storeUrl: 'https://emruz.test/kits',
  catalog: async () => ({ latest: bundle.ref, items: bundle.manifest.items }),
  decide: (i, l) => decide(i, ents, l),
  readSkill: async (i: ManifestItem) => ({ text: asText(files.get(`${i.path}/SKILL.md`))!, files: skillFiles(bundle, i) }),
  readFile: async (i: ManifestItem, _ref, rel) => asText(files.get(`${i.path}/${rel}`)),
  packTitle: (p) => `Emruz ${p} kit`,
  audit: async (k) => void audits.push(k),
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- test reads loosely shaped JSON-RPC results
type Loose = { result?: any; error?: any } | null;
const call = async (method: string, params?: unknown, id: number | null = 1) =>
  (await handleMessage(id === null ? { jsonrpc: '2.0', method, params } : { jsonrpc: '2.0', id, method, params }, deps)) as Loose;

const init = await call('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } });
assert.equal(init!.result.protocolVersion, '2025-06-18');
assert.equal((await call('initialize', { protocolVersion: '1999-01-01' }))!.result.protocolVersion, '2025-11-25', 'unknown version: offer ours');
assert.equal(await call('notifications/initialized', undefined, null), null, 'notifications get no reply');
assert.deepEqual((await call('ping'))!.result, {});
const tools = (await call('tools/list'))!.result.tools.map((t: { name: string; annotations: { readOnlyHint: boolean } }) => [t.name, t.annotations.readOnlyHint]);
assert.deepEqual(tools, [['list_skills', true], ['search_skills', true], ['get_skill', true], ['get_skill_file', true]], 'read-only tools only');
assert.equal((await call('tools/call', { name: 'delete_everything', arguments: {} }))!.error.code, -32602);
assert.equal((await call('nope'))!.error.code, -32601);
assert.equal((await handleMessage({ id: 1, method: 'ping' }, deps))!.error!.code, -32600, 'jsonrpc 2.0 required');

const tool = async (name: string, args: Record<string, unknown>) => (await call('tools/call', { name, arguments: args }))!.result;
// Signed in, no kits: lists everything, reads only free
const list = await tool('list_skills', {});
assert.equal(list.structuredContent.skills.length, 5);
assert.deepEqual(list.structuredContent.skills.filter((s: { available: boolean }) => s.available).map((s: { name: string }) => s.name), ['testing-kit']);
assert.equal((await tool('list_skills', { pack: 'marketing' })).structuredContent.skills.length, 1);
assert.equal((await tool('list_skills', { pack: 'product' })).structuredContent.skills.length, 1, 'Product Kit pack (#81)');
assert.equal((await tool('list_skills', { access: 'free' })).structuredContent.skills.length, 1);
assert.equal((await tool('list_skills', { access: 'pro' })).structuredContent.skills.length, 4, 'pro filter (#169)');
assert.equal((await tool('list_skills', { access: 'full' })).structuredContent.skills.length, 4, 'full is an alias for pro');
assert.ok(list.structuredContent.skills.every((s: { access: string }) => s.access === 'free' || s.access === 'pro'), 'skills are listed as free or pro');
assert.deepEqual((await tool('search_skills', { query: 'founder' })).structuredContent.skills.map((s: { name: string }) => s.name), ['founder-kit']);
let got = await tool('get_skill', { name: 'testing-kit' });
assert.match(got.content[0].text, /^# testing-kit/);
assert.match(got.content[0].text, /lanes\/one\.md/, 'lists supporting files');
// A paid skill on a free account: a next step naming the pack and the Kit Pass, not an error (#139)
const upgrade = (r: { isError?: boolean; structuredContent?: { upgrade?: { pack: string } } }) => !r.isError && !!r.structuredContent?.upgrade;
got = await tool('get_skill', { name: 'marketing-kit' });
assert.equal(got.isError, undefined, 'the upgrade message is not an error');
assert.match(got.content[0].text, /paid skill in the Emruz marketing kit.*emruz\.test\/kits#kit-marketing/s);
assert.match(got.content[0].text, /Emruz all kit.*emruz\.test\/kits#bundle/s, 'names the Kit Pass with a link');
assert.equal(got.structuredContent.upgrade.pack, 'marketing');
assert.ok(!/^# marketing-kit/.test(got.content[0].text), 'no skill text in the upgrade message');
assert.ok(audits.includes('content_denied'));
assert.ok(upgrade(await tool('get_skill_file', { name: 'marketing-kit', path: 'SKILL.md' })), 'files are checked too');
assert.equal((await tool('get_skill_file', { name: 'testing-kit', path: '../security/web-app-security/SKILL.md' })).isError, true, 'no path traversal');
assert.equal((await tool('get_skill_file', { name: 'testing-kit', path: 'lanes/one.md' })).content[0].text, 'lane one');

// Entitlement is checked on every call, not at sign-in: grant, then revoke
ents = [{ pack: 'marketing', throughRef: null }];
assert.match((await tool('get_skill', { name: 'marketing-kit' })).content[0].text, /^# marketing-kit/);
assert.ok(upgrade(await tool('get_skill', { name: 'web-app-security' })), 'marketing only: no release kit');
ents = [];
assert.ok(upgrade(await tool('get_skill', { name: 'marketing-kit' })), 'revoked takes effect on the next call');

// Resources follow the same rule
ents = [{ pack: 'founder', throughRef: null }];
const res = (await call('resources/list'))!.result.resources.map((r: { name: string }) => r.name).sort();
assert.deepEqual(res, ['founder-kit', 'testing-kit']);
assert.match((await call('resources/read', { uri: 'emruz-kits://skill/founder-kit' }))!.result.contents[0].text, /^# founder-kit/);
assert.equal((await call('resources/read', { uri: 'emruz-kits://skill/marketing-kit' }))!.error.code, -32002);

// Product Kit (#81): its own entitlement or the bundle serves it
ents = [];
assert.ok(upgrade(await tool('get_skill', { name: 'architecture-panel' })), 'paid without an entitlement');
ents = [{ pack: 'product', throughRef: null }];
assert.match((await tool('get_skill', { name: 'architecture-panel' })).content[0].text, /^# architecture-panel/);
assert.ok(upgrade(await tool('get_skill', { name: 'marketing-kit' })), 'product only: no marketing kit');
ents = [{ pack: 'all', throughRef: null }];
assert.match((await tool('get_skill', { name: 'architecture-panel' })).content[0].text, /^# architecture-panel/, 'bundle covers product');

// ---------- Prerequisites in the protocol (#152) ----------
{
  const reqManifest = validateManifest({
    ...manifest,
    items: [
      item('testing-kit', 'release', 'free'),
      { ...item('web-app-security', 'release', 'pro', 'security'), requires: ['testing-kit'] },
      item('founder-kit', 'founder', 'pro', 'founder'),
      // paid skill whose prerequisite is paid in another pack
      { ...item('marketing-kit', 'marketing', 'pro', 'marketing'), requires: ['founder-kit', 'testing-kit'] },
      // free skill whose prerequisite is paid
      { ...item('architecture-panel', 'product', 'free', 'architecture'), requires: ['founder-kit'] },
    ],
  });
  assert.ok(reqManifest.ok);
  const reqDeps: McpDeps = { ...deps, catalog: async () => ({ latest: bundle.ref, items: reqManifest.manifest.items }), readSkill: async (i) => ({ text: `# ${i.name}`, files: [] }) };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- loosely shaped JSON-RPC results
  const rtool = async (name: string, args: Record<string, unknown>): Promise<any> =>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ((await handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, reqDeps)) as any).result;

  ents = [];
  const rlist = await rtool('list_skills', {});
  const row = (n: string) => rlist.structuredContent.skills.find((s: { name: string }) => s.name === n);
  assert.deepEqual(row('marketing-kit').requires, ['founder-kit', 'testing-kit'], 'listing carries requires');
  assert.deepEqual(row('testing-kit').requires, [], 'no prerequisites: []');
  assert.match(rlist.content[0].text, /- marketing-kit \([^)]*; run first: founder-kit, testing-kit\)/, 'listing text names prerequisites');
  assert.doesNotMatch(rlist.content[0].text, /- testing-kit \([^)]*run first/);

  // Paid skill, paid prerequisite in another pack: the message names both kits; free prerequisites are not named
  const msg = await rtool('get_skill', { name: 'marketing-kit' });
  assert.equal(msg.isError, undefined);
  assert.match(msg.content[0].text, /marketing-kit is a paid skill in the Emruz marketing kit\. It builds on a paid skill you don't have yet: founder-kit \(Emruz founder kit, https:\/\/emruz\.test\/kits#kit-founder\)\./);
  assert.match(msg.content[0].text, /Emruz all kit for every kit, including packs added later, at https:\/\/emruz\.test\/kits#bundle/, 'same Kit Pass link');
  assert.deepEqual(msg.structuredContent.upgrade.prerequisites, [{ skill: 'founder-kit', pack: 'founder', kit: 'Emruz founder kit', kitUrl: 'https://emruz.test/kits#kit-founder' }]);
  assert.doesNotMatch(msg.content[0].text, /testing-kit/, 'free prerequisite is not an upgrade reason');
  // Paid skill with only a free prerequisite: the #139 message as before
  const plain = await rtool('get_skill', { name: 'web-app-security' });
  assert.doesNotMatch(plain.content[0].text, /builds on/);
  assert.deepEqual(plain.structuredContent.upgrade.prerequisites, []);

  // Free skill, paid prerequisite: served, with a note naming the paid skill, its kit and the Kit Pass
  const freeWithPaid = await rtool('get_skill', { name: 'architecture-panel' });
  assert.match(freeWithPaid.content[0].text, /^# architecture-panel/);
  assert.match(freeWithPaid.content[0].text, /Run these skills first \(load with get_skill\): founder-kit/);
  assert.match(freeWithPaid.content[0].text, /founder-kit \(Emruz founder kit, https:\/\/emruz\.test\/kits#kit-founder\).*Emruz all kit for every kit, at https:\/\/emruz\.test\/kits#bundle/s);

  // With the prerequisite's kit, no paid-prerequisite note
  ents = [{ pack: 'founder', throughRef: null }];
  const owned = await rtool('get_skill', { name: 'architecture-panel' });
  assert.match(owned.content[0].text, /Run these skills first.*founder-kit/s, 'prerequisites still shown');
  assert.doesNotMatch(owned.content[0].text, /don't have yet/);
  ents = [];
}

console.log('kits content passed');
