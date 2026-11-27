#!/usr/bin/env node
// Write an FAQ export from /admin/faq (#97) into content/faq, one file per FAQ, for code-side updates.
//   node scripts/faq-split.mjs ~/Downloads/emruz-faq-2026-12-01.md
// Existing files with the same key are replaced; other files are left alone. Review the diff, then commit.
// Note: a code change to an FAQ an admin edited waits on /admin/faq until an admin picks a version.
import fs from 'node:fs';
import path from 'node:path';

const MARK = '<!-- faq -->';
const file = process.argv[2];
if (!file) {
  console.error('Usage: node scripts/faq-split.mjs <export.md>');
  process.exit(1);
}
const dir = path.resolve('content/faq');
const text = fs.readFileSync(file, 'utf8').replace(/\r\n?/g, '\n');
const chunks = text.split(new RegExp(`^${MARK}$`, 'm')).slice(1);
if (!chunks.length) {
  console.error(`No FAQs found: each one follows a ${MARK} line.`);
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
console.log(`Wrote ${n} FAQ files to content/faq. Run npm test to check them.`);
