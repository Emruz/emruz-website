// Motiv Brain backup and restore (#168): the #backup section the emruz-kb entries link to, backup in
// present tense (motiv-brain 0.8.0), and the restore-without-Brain page kept unlisted. Run: npm test
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');
const walk = (dir: string): string[] =>
  readdirSync(path.join(root, dir)).flatMap((n) => {
    const p = `${dir}/${n}`;
    return statSync(path.join(root, p)).isDirectory() ? walk(p) : [p];
  });

// The section exists, has the anchor and is in the page's section links
const page = read('src/app/motiv/brain/page.tsx');
assert.match(page, /<section id="backup"/, '/motiv/brain#backup resolves');
assert.match(page, /\{ label: 'Backup', href: '#backup' \}/, 'the header links the section');
assert.match(page, /brainBackup\.map/, 'the section renders brainBackup');
assert.match(page, /href="\/contact"/, 'a refused restore has a next step');

// The four topics the kb entries cover, in present tense and matching motiv-brain 0.8.0
const brain = read('src/content/brain.ts');
const backup = brain.slice(brain.indexOf('export const brainBackup'), brain.indexOf('export const brainTogether'));
for (const t of ['Your first backup asks for your recovery key once', 'Restore on a new computer', 'Why a restore is refused', 'Restore without Brain']) {
  assert.ok(backup.includes(`title: '${t}'`), `section covers: ${t}`);
}
for (const s of ['does not save it', '`brain backup restore --remote <your backup address>`', '`brain keys device add`', 'nothing is written until you do', '`AGE-SECRET-KEY-1`', '`RESTORE.md`', 'git, age, ssh-keygen and OpenSSL 3']) {
  assert.ok(backup.includes(s), `section says: ${s}`);
}
assert.doesNotMatch(backup, /\bwill\b|\bwon’t\b/, 'backup is described as shipped');
const feature = brain.match(/title: 'Encrypted backup', text: '([^']+)'/)?.[1] ?? '';
assert.match(feature, /^Backups leave your computer only encrypted and signed/, 'the feature card says backups are encrypted now');
assert.match(feature, /The index will be encrypted too\.$/, 'index encryption stays future tense (not in 0.8.0)');

// The recipe page is noindex, outside the sitemap and robots.txt, and nothing else on the site links it
const restore = read('src/app/motiv/brain/restore/page.tsx');
assert.match(restore, /robots: \{ index: false, follow: false \}/, 'the recipe page is noindex');
assert.doesNotMatch(read('src/app/sitemap.ts'), /brain\/restore/, 'not in the sitemap');
assert.doesNotMatch(read('src/app/robots.ts'), /brain\/restore/, 'robots.txt does not name it');
const linking = walk('src').filter((p) => /\.(ts|tsx|json|md)$/.test(p) && p !== 'src/app/motiv/brain/restore/page.tsx' && read(p).includes('/motiv/brain/restore'));
assert.deepEqual(linking, [], 'no site page or content links the recipe page');
for (const s of ['AGE-SECRET-KEY-1', 'restore-without-brain.sh', 'brew install age openssl@3', 'OpenSSH 8.9', 'Nothing can prove a backup is the newest one']) {
  assert.ok(restore.includes(s), `recipe page says: ${s}`);
}
assert.ok(!restore.includes('—') && !brain.includes('—'), 'no em dashes');
