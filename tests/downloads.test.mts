// Download page picks the right installer. Run: npm run test:downloads
import assert from 'node:assert/strict';
import { detectPlatform, macArch, parseRelease } from '../src/lib/motiv-downloads.ts';

const names = [
  'Motiv_0.32.0_x64.dmg', 'Motiv_0.32.0_x64.dmg.sha256',
  'Motiv_0.32.0_aarch64.dmg', 'Motiv_0.32.0_aarch64.dmg.sha256',
  'Motiv_0.32.0_amd64.AppImage', 'Motiv_0.32.0_amd64.AppImage.sha256',
  'Motiv_0.32.0_amd64.deb', 'Motiv_0.32.0_x64-setup.exe', 'Motiv_0.32.0_x64-setup.exe.sha256',
  'Motiv_0.32.0_x64_en-US.msi', 'Motiv_0.32.0_x64_en-US.msi.sha256',
];
const r = parseRelease('v0.32.0', names.map((name) => ({ name, url: `https://x/${name}`, size: 1 })));
assert.equal(r.version, '0.32.0');
assert.equal(r.primary.mac?.name, 'Motiv_0.32.0_aarch64.dmg');
assert.equal(r.primary.windows?.name, 'Motiv_0.32.0_x64-setup.exe');
assert.equal(r.primary.linux?.name, 'Motiv_0.32.0_amd64.AppImage');
assert.equal(r.all.length, 6, 'checksums are not offered as downloads');

// Intel Macs get their own labelled installer (#120)
assert.deepEqual(r.mac.map((d) => d.name), ['Motiv_0.32.0_aarch64.dmg', 'Motiv_0.32.0_x64.dmg'], 'Apple Silicon first, then Intel');
assert.equal(r.mac[0].arch, 'apple-silicon');
assert.equal(r.mac[0].kind, 'Mac installer (Apple Silicon)');
assert.equal(r.mac[1].arch, 'intel');
assert.equal(r.mac[1].kind, 'Mac installer (Intel)');
assert.ok(!r.all.some((d) => d.name.includes('x64.dmg') && /Apple Silicon/.test(d.kind)), 'x64 build is never labelled Apple Silicon');
assert.equal(macArch('Motiv_1.0.0_arm64.dmg'), 'apple-silicon');
assert.equal(macArch('Motiv_1.0.0_x86_64.dmg'), 'intel');
assert.equal(macArch('Motiv_1.0.0_universal.dmg'), 'universal');
const u = parseRelease('v1.0.0', ['Motiv_1.0.0_universal.dmg', 'Motiv_1.0.0_x64.dmg'].map((name) => ({ name, url: name, size: 1 })));
assert.equal(u.primary.mac?.name, 'Motiv_1.0.0_universal.dmg', 'a universal build is recommended when there is one');

assert.equal(detectPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15'), 'mac');
assert.equal(detectPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0 Safari/537.36'), 'windows');
assert.equal(detectPlatform('Mozilla/5.0 (X11; Linux x86_64) Firefox/131.0'), 'linux');
assert.equal(detectPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1'), null);
assert.equal(detectPlatform('Mozilla/5.0 (Linux; Android 15) Chrome/130.0 Mobile'), null);
assert.equal(detectPlatform(null), null);
console.log('downloads: ok');
