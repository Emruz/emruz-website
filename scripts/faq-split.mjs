#!/usr/bin/env node
// Write a knowledge base export from /admin/faq (#97, #98) into an emruz-kb checkout, one file per entry.
//   node scripts/faq-split.mjs ~/Downloads/emruz-kb-v2026.11.1.md ../emruz-kb
// Files with the same key are replaced; other files are left alone. Review the diff in emruz-kb, then commit there.
import fs from 'node:fs';
import path from 'node:path';

const MARK = '<!-- faq -->';
const [file, kbDir] = process.argv.slice(2);
if (!file || !kbDir) {
  console.error('Usage: node scripts/faq-split.mjs <export.md> <emruz-kb folder>');
  process.exit(1);
}
const dir = path.resolve(kbDir, 'entries');
fs.mkdirSync(dir, { recursive: true });
const text = fs.readFileSync(file, 'utf8').replace(/\r\n?/g, '\n');
const chunks = text.split(new RegExp(`^${MARK}$`, 'm')).slice(1);
if (!chunks.length) {
  console.error(`No entries found: each one follows a ${MARK} line.`);
  process.exit(1);
}
let n = 0;
for (const chunk of chunks) {
  const body = chunk.trim() + '\n';
  const key = /^key:\s*([a-z0-9][a-z0-9-]{0,79})\s*$/m.exec(body)?.[1];
  if (!key || !body.startsWith('---\n')) {
    console.error(`Skipped a block without a valid key:\n${body.slice(0, 120)}`);
    continue;
  }
  fs.writeFileSync(path.join(dir, `${key}.md`), body);
  n++;
}
console.log(`Wrote ${n} entries to ${dir}. Check them with: npm run kb:check -- ${kbDir}`);
