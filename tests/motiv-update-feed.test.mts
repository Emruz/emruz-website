// Motiv update feed (#166): Tauri updater JSON or 204 per platform and version, the admin min_version override,
// upgrade reports, daily totals with no IP, and migration 049. The fixture is the synthetic latest.json from the
// Motiv chat; real asset names come from Motiv #103, so urls are read from the file, never built. Run: npm test
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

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
const core = await import('../src/lib/server/motiv-updates-core.ts');
const { cleanVersion, compareVersions, feedFor, parseBundle, parseCheck, parseLatest, parseReport, safeUrl, successRate } = core;
const fixture = JSON.parse(read('tests/fixtures/motiv-latest.json'));

// ---------- Versions ----------
assert.equal(cleanVersion('0.37.4'), '0.37.4');
assert.equal(cleanVersion('v0.37.4'), '0.37.4');
assert.equal(cleanVersion('00.037.4'), '0.37.4');
assert.equal(cleanVersion('0.38.0-beta.1'), '0.38.0-beta.1');
for (const bad of ['0.37', '0.37.4.1', 'latest', '', '0.37.4+build', '1.2.3-' + 'x'.repeat(40), 7]) assert.equal(cleanVersion(bad), null, String(bad));
assert.ok(compareVersions('0.39.0', '0.38.9') > 0);
assert.ok(compareVersions('0.10.0', '0.9.0') > 0, 'numeric, not text');
assert.equal(compareVersions('0.39.0', '0.39.0'), 0);
assert.ok(compareVersions('0.39.0-beta.1', '0.39.0') < 0, 'a pre-release sorts before its release');
assert.ok(compareVersions('0.39.0-beta.2', '0.39.0-beta.10') < 0);
assert.ok(compareVersions('0.39.0-beta', '0.39.0-beta.1') < 0);

// ---------- Path ----------
assert.deepEqual(parseCheck('darwin', 'aarch64', '0.37.4'), { target: 'darwin', arch: 'aarch64', version: '0.37.4' });
assert.equal(parseCheck('macos', 'aarch64', '0.37.4'), 'target must be darwin, windows or linux.');
assert.equal(parseCheck('darwin', 'arm64', '0.37.4'), 'arch must be aarch64 or x86_64.');
assert.equal(parseCheck('darwin', 'aarch64', 'nope'), 'current_version is invalid.');
assert.equal(parseCheck('__proto__', 'aarch64', '0.37.4'), 'target must be darwin, windows or linux.');

// ---------- latest.json ----------
const latest = parseLatest(fixture);
assert.equal(typeof latest, 'object');
if (typeof latest === 'string') throw new Error(latest);
assert.equal(latest.version, '0.39.0');
assert.equal(latest.min_version, '0.0.0');
assert.deepEqual(Object.keys(latest.platforms).sort(), ['darwin-aarch64', 'darwin-x86_64', 'linux-x86_64', 'windows-x86_64']);
assert.equal(parseLatest({ ...fixture, version: 'x' }), 'version is invalid');
assert.equal(parseLatest({ ...fixture, pub_date: 'soon' }), 'pub_date is invalid');
assert.equal(parseLatest({ ...fixture, min_version: 'x' }), 'min_version is invalid');
assert.equal(parseLatest({ ...fixture, platforms: {} }), 'no usable platforms');
assert.equal(parseLatest([]), 'not a JSON object');
assert.equal((parseLatest({ ...fixture, min_version: undefined }) as { min_version: unknown }).min_version, null);
// Only motiv-releases release files are passed on
assert.equal(safeUrl('https://evil.example/Emruz/motiv-releases/releases/download/v1/x'), null);
assert.equal(safeUrl('https://github.com/Emruz/motiv/releases/download/v1/x'), null);
assert.equal(safeUrl('http://github.com/Emruz/motiv-releases/releases/download/v1/x'), null);
assert.equal(safeUrl('https://github.com/Emruz/motiv-releases/releases/download/v1/x?y=1'), null);
assert.equal(safeUrl('https://github.com/Emruz/motiv-releases/releases/download/../../../other/x'), null);
const mixed = parseLatest({
  ...fixture,
  platforms: { ...fixture.platforms, 'linux-x86_64': { signature: 'TEST', url: 'https://evil.example/x' }, 'darwin-x86_64': { url: fixture.platforms['darwin-x86_64'].url } },
});
if (typeof mixed === 'string') throw new Error(mixed);
assert.deepEqual(Object.keys(mixed.platforms).sort(), ['darwin-aarch64', 'windows-x86_64'], 'bad url or no signature drops the platform');

// ---------- Feed ----------
for (const [target, arch] of [['darwin', 'aarch64'], ['darwin', 'x86_64'], ['windows', 'x86_64'], ['linux', 'x86_64']] as const) {
  const key = `${target}-${arch}`;
  const body = feedFor(latest, parseCheck(target, arch, '0.37.4') as never, null);
  assert.deepEqual(body, {
    version: '0.39.0',
    notes: 'Test notes',
    pub_date: '2026-12-15T00:00:00Z',
    min_version: '0.0.0',
    url: fixture.platforms[key].url,
    signature: 'TEST',
  }, `${key} gets its own url and signature from the file, flat, with min_version at the top level`);
}
const check = (t: string, a: string, v: string) => parseCheck(t, a, v) as never;
assert.equal(feedFor(latest, check('windows', 'aarch64', '0.37.4'), null), null, 'a platform not in the file: 204');
assert.equal(feedFor(latest, check('linux', 'aarch64', '0.37.4'), null), null);
assert.equal(feedFor(latest, check('darwin', 'aarch64', '0.39.0'), null), null, 'up to date: 204');
assert.equal(feedFor(latest, check('darwin', 'aarch64', '0.40.0'), null), null, 'newer than the release: 204');
assert.ok(feedFor(latest, check('darwin', 'aarch64', '0.39.0-beta.3'), null), 'a pre-release gets the release');
assert.equal(feedFor(null, check('darwin', 'aarch64', '0.37.4'), null), null, 'no latest.json: 204');
// The admin setting overrides the file's min_version
assert.equal(feedFor(latest, check('darwin', 'aarch64', '0.37.4'), '0.36.0')!.min_version, '0.36.0');
assert.equal(feedFor({ ...latest, min_version: null }, check('darwin', 'aarch64', '0.37.4'), null)!.min_version, '0.0.0');
assert.equal(feedFor({ ...latest, min_version: '0.30.0' }, check('darwin', 'aarch64', '0.37.4'), null)!.min_version, '0.30.0');


// ---------- Installer type (?bundle=, Motiv #103) ----------
assert.equal(parseBundle('deb'), 'deb');
for (const b of ['app', 'nsis', 'msi', 'appimage']) assert.equal(parseBundle(b), b);
for (const b of ['unknown', '', null, 'DEB', 'rpm', '__proto__', 'deb ']) assert.equal(parseBundle(b), null, `${String(b)} is ignored`);
const dl = (f: string) => `https://github.com/Emruz/motiv-releases/releases/download/v0.39.0/${f}`;
const full = parseLatest({
  ...fixture,
  platforms: {
    ...fixture.platforms,
    'darwin-aarch64-app': { signature: 'APP', url: dl('Motiv_aarch64.app.tar.gz') },
    'darwin-x86_64-app': { signature: 'APP', url: dl('Motiv_x64.app.tar.gz') },
    'windows-x86_64-nsis': { signature: 'NSIS', url: dl('Motiv_0.39.0_x64-setup.exe') },
    'windows-x86_64-msi': { signature: 'MSI', url: dl('Motiv_0.39.0_x64_en-US.msi') },
    'linux-x86_64-appimage': { signature: 'APPIMAGE', url: dl('Motiv_0.39.0_amd64.AppImage') },
    'linux-x86_64-deb': { signature: 'DEB', url: dl('Motiv_0.39.0_amd64.deb') },
  },
}) as Exclude<ReturnType<typeof parseLatest>, string>;
const sig = (t: string, a: string, b: string | null) => feedFor(full, check(t, a, '0.37.4'), null, parseBundle(b))?.signature;
assert.equal(sig('linux', 'x86_64', 'deb'), 'DEB', 'a .deb install gets the .deb, not the AppImage');
assert.equal(sig('linux', 'x86_64', 'appimage'), 'APPIMAGE');
assert.equal(sig('windows', 'x86_64', 'msi'), 'MSI', 'an .msi install gets the .msi, not NSIS');
assert.equal(sig('windows', 'x86_64', 'nsis'), 'NSIS');
assert.equal(sig('darwin', 'aarch64', 'app'), 'APP');
assert.equal(sig('linux', 'x86_64', null), 'TEST', 'no bundle: the plain key');
assert.equal(sig('linux', 'x86_64', 'unknown'), 'TEST', 'unknown bundle: ignored, plain key');
assert.equal(sig('darwin', 'aarch64', 'deb'), 'TEST', 'no {target}-{arch}-{bundle} entry: falls back to the plain key');
assert.equal(sig('windows', 'x86_64', 'msi'), 'MSI');
assert.equal(feedFor(latest, check('darwin', 'aarch64', '0.37.4'), null, 'app')!.signature, 'TEST', 'the four-key file still works with a bundle');
const onlyBundled = parseLatest({ ...fixture, platforms: { 'linux-x86_64-deb': { signature: 'DEB', url: dl('Motiv_0.39.0_amd64.deb') } } }) as typeof full;
assert.equal(feedFor(onlyBundled, check('linux', 'x86_64', '0.37.4'), null, 'appimage'), null, 'neither key exists: 204');
assert.equal(feedFor(onlyBundled, check('linux', 'x86_64', '0.37.4'), null, 'deb')!.signature, 'DEB');
assert.deepEqual(Object.keys(feedFor(full, check('linux', 'x86_64', '0.37.4'), '0.36.0', 'deb')!).sort(), ['min_version', 'notes', 'pub_date', 'signature', 'url', 'version']);
assert.match(read('src/app/api/motiv/v1/update/[target]/[arch]/[version]/route.ts'), /parseBundle\(new URL\(req\.url\)\.searchParams\.get\('bundle'\)\)/);

// ---------- Lookup from GitHub ----------
const { latestUpdate } = await import('../src/lib/server/motiv-updates.ts');
function fakeGitHub(assets: string[], file: unknown = fixture, status = 200) {
  const calls: Array<{ url: string; auth: string | null }> = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, auth: new Headers(init.headers).get('authorization') });
    if (url.endsWith('/releases/latest')) {
      if (status !== 200) return new Response('{}', { status });
      return Response.json({ tag_name: 'v0.39.0', assets: assets.map((name) => ({ name, browser_download_url: `https://github.com/Emruz/motiv-releases/releases/download/v0.39.0/${name}` })) });
    }
    return new Response(typeof file === 'string' ? file : JSON.stringify(file));
  }) as typeof fetch;
  return { f, calls };
}
process.env.MOTIV_RELEASES_GITHUB_TOKEN = 'github_pat_test';
{
  const { f, calls } = fakeGitHub(['Motiv_0.39.0_x64-setup.exe', 'latest.json']);
  const r = await latestUpdate(f);
  assert.ok(r.ok && r.release.version === '0.39.0' && r.tag === 'v0.39.0');
  assert.equal(calls[0].url, 'https://api.github.com/repos/Emruz/motiv-releases/releases/latest');
  assert.equal(calls[0].auth, 'Bearer github_pat_test', 'the token goes to the GitHub API');
  assert.equal(calls[1].auth, null, 'no token to the download host');
}
{
  const r = await latestUpdate(fakeGitHub(['Motiv_0.37.4_x64-setup.exe']).f);
  assert.deepEqual(r, { ok: false, tag: 'v0.39.0', reason: 'release v0.39.0 has no latest.json' }, 'no latest.json: not an error');
}
assert.equal((await latestUpdate(fakeGitHub(['latest.json'], 'not json').f)).ok, false);
{
  const { calls } = fakeGitHub([]);
  const f = (async (url: string) => {
    calls.push({ url, auth: null });
    return url.endsWith('/releases/latest')
      ? Response.json({ tag_name: 'v0.39.0', assets: [{ name: 'latest.json', browser_download_url: 'http://169.254.169.254/latest.json' }] })
      : Response.json(fixture);
  }) as typeof fetch;
  assert.deepEqual(await latestUpdate(f), { ok: false, tag: 'v0.39.0', reason: 'latest.json has an unexpected download url' });
  assert.equal(calls.length, 1, 'no request to a url outside motiv-releases');
}
assert.equal((await latestUpdate(fakeGitHub(['latest.json'], { version: 'x' }).f)).ok, false);
assert.equal((await latestUpdate(fakeGitHub(['latest.json'], fixture, 403).f)).ok, false, 'GitHub refusing: no update, no throw');
delete process.env.MOTIV_RELEASES_GITHUB_TOKEN;
{
  const { f, calls } = fakeGitHub(['latest.json']);
  assert.ok((await latestUpdate(f)).ok, 'works without a token');
  assert.equal(calls[0].auth, null);
}

// ---------- Upgrade reports ----------
const report = { from_version: '0.37.4', to_version: '0.39.0', target: 'darwin', arch: 'aarch64', result: 'success', tier: 'pro' };
assert.deepEqual(parseReport({ ...report, device_id: 'x', ip: '1.2.3.4' }), report, 'other fields are dropped');
assert.equal(parseReport({ ...report, from_version: 'x' }), 'from_version is invalid.');
assert.equal(parseReport({ ...report, to_version: '' }), 'to_version is invalid.');
assert.equal(parseReport({ ...report, target: 'mac' }), 'target must be darwin, windows or linux.');
assert.equal(parseReport({ ...report, arch: 'arm' }), 'arch must be aarch64 or x86_64.');
assert.equal(parseReport({ ...report, result: 'ok' }), 'result must be success or failure.');
assert.equal(parseReport({ ...report, tier: 'lifetime' }), 'tier must be free or pro.');
assert.equal(successRate(0, 0), null);
assert.equal(successRate(3, 1), 75);

// ---------- Daily totals, no IP ----------
const dir = 'netlify/database/migrations';
assert.equal(readdirSync(new URL(`../${dir}`, import.meta.url)).filter((f) => f.startsWith('049_')).length, 1, 'one migration numbered 049');
const mig = read(`${dir}/049_motiv_update_counts.sql`).split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
assert.doesNotMatch(mig, /\b(alter|drop|delete|update)\b/i, 'new tables only, so a rollback works');
assert.match(mig, /create table if not exists motiv_update_checks[\s\S]*primary key \(day, version, target, arch\)/);
assert.match(mig, /create table if not exists motiv_upgrade_reports[\s\S]*primary key \(day, from_version, to_version, target, arch, result, tier\)/);
assert.doesNotMatch(mig, /\bip\b|device|account|subscription/i, 'no IP, device or account columns');
const server = read('src/lib/server/motiv-updates.ts');
assert.match(server, /on conflict \(day, version, target, arch\) do update set count = motiv_update_checks\.count \+ 1/, 'one row per day, not per check');
for (const f of ['src/lib/server/motiv-updates.ts', 'src/app/api/motiv/v1/update/[target]/[arch]/[version]/route.ts', 'src/app/api/motiv/v1/update/report/route.ts']) {
  const src = read(f);
  assert.doesNotMatch(src, /clientIp|x-forwarded-for|x-nf-client-connection-ip|licensingRoute|logEvent/, `${f} doesn't read or keep the IP`);
}

// ---------- Setting, admin and pages ----------
const { checkSetting, resolveSettings, settingDef } = await import('../src/lib/server/settings-core.ts');
const def = settingDef('motiv_min_version')!;
assert.equal(def.kind, 'version');
assert.deepEqual(checkSetting(def, 'v0.38.0'), { ok: true, value: '0.38.0' });
assert.deepEqual(checkSetting(def, ''), { ok: true, value: null });
assert.equal(checkSetting(def, '0.38').ok, false);
assert.equal(resolveSettings({}).motivMinVersion, null);
assert.equal(resolveSettings({ motiv_min_version: '0.38.0' }).motivMinVersion, '0.38.0');
assert.match(read('src/app/admin/settings/page.tsx'), /case 'version':/);
const admin = read('src/app/admin/motiv/updates/page.tsx');
assert.match(admin, /isAdmin\(account\)\) notFound\(\)/, 'admins only');
assert.match(admin, /installCounts\(\)[\s\S]*upgradeCounts\(\)/);
assert.match(read('src/app/admin/motiv/page.tsx'), /href="\/admin\/motiv\/updates"/, 'linked from /admin/motiv');
assert.match(read('src/app/api/motiv/v1/update/[target]/[arch]/[version]/route.ts'), /status: 204/);
assert.match(read('src/app/api/motiv/v1/update/report/route.ts'), /content-length[\s\S]*> 2000/, 'report body size is capped');
assert.match(read('docs/motiv-backend-setup.md'), /MOTIV_RELEASES_GITHUB_TOKEN/, 'setup documents the token');

console.log('motiv-update-feed: ok');
