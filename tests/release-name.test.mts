// Release names are vYY.MM.# (#141): bump.sh sets YY.M.# in package.json, release-name.sh pads the month,
// ship.sh checks CHANGELOG.md for that name. Run: npm test
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dirs: string[] = [];

function setup(version: string): string {
  const d = mkdtempSync(join(tmpdir(), 'release-name-'));
  dirs.push(d);
  mkdirSync(join(d, 'scripts'));
  for (const f of ['bump.sh', 'release-name.sh']) copyFileSync(join(root, 'scripts', f), join(d, 'scripts', f));
  writeFileSync(join(d, 'package.json'), JSON.stringify({ name: 't', version }, null, 2) + '\n');
  return d;
}

function sh(dir: string, script: string, env: Record<string, string> = {}) {
  const r = spawnSync('bash', [`scripts/${script}`], { cwd: dir, env: { ...process.env, ...env }, encoding: 'utf8' });
  assert.equal(r.status, 0, `${script}: ${r.stdout}${r.stderr}`);
  return r.stdout.trim();
}

const version = (d: string) => JSON.parse(readFileSync(join(d, 'package.json'), 'utf8')).version;

try {
  // Name: two-digit year, padded month, release number
  assert.equal(sh(setup('26.12.2'), 'release-name.sh'), 'v26.12.2');
  assert.equal(sh(setup('27.1.3'), 'release-name.sh'), 'v27.01.3');

  // Bump: from the old YYYYMM.#.0 numbering in the same month, keep counting
  let d = setup('202612.1.0');
  assert.match(sh(d, 'bump.sh', { BUMP_MONTH: '2026-12' }), /Release v26\.12\.2/);
  assert.equal(version(d), '26.12.2');
  assert.equal(sh(d, 'release-name.sh'), 'v26.12.2');

  // Bump: next release in the same month, then a new month starts at .1 with a padded name
  assert.match(sh(d, 'bump.sh', { BUMP_MONTH: '2026-12' }), /Release v26\.12\.3/);
  assert.equal(version(d), '26.12.3');
  assert.match(sh(d, 'bump.sh', { BUMP_MONTH: '2027-01' }), /Release v27\.01\.1/);
  assert.equal(version(d), '27.1.1');

  // Old numbering from an earlier month starts this month at .1
  d = setup('202611.14.0');
  assert.match(sh(d, 'bump.sh', { BUMP_MONTH: '2026-12' }), /Release v26\.12\.1/);

  // Ship uses the shared name, not package.json's raw version
  const ship = readFileSync(join(root, 'scripts/ship.sh'), 'utf8');
  assert.match(ship, /release="\$\(bash "\$\(dirname "\$0"\)\/release-name\.sh"\)"/);
  assert.doesNotMatch(ship, /version%\.0/);
  assert.match(readFileSync(join(root, 'CHANGELOG.md'), 'utf8'), /^## v\d{2}\.\d{2}\.\d+$/m, 'CHANGELOG.md uses vYY.MM.#');
} finally {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
}

console.log('release name tests passed');
