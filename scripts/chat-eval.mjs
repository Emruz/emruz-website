#!/usr/bin/env node
// Chat evaluation (#104): asks the questions in tests/fixtures/eval/*.json of the local chat, once
// with word matching alone and once with meaning, and reports how often each gets it right.
//
//   npm run local          (the site on http://localhost:3000)
//   npm run chat:demo      (for the demo set)
//   npm run chat:eval [-- emruz demo] [-- --verbose]
//
// Only works outside production: the server skips logging and the rate limit for these questions.
import { readFileSync } from 'node:fs';
import path from 'node:path';

const BASE = (process.env.CHAT_ORIGIN || 'http://localhost:3000').replace(/\/$/, '');
const args = process.argv.slice(2);
const verbose = args.includes('--verbose');
const sets = args.filter((a) => !a.startsWith('--'));
const names = sets.length ? sets : ['emruz', 'demo'];

async function ask(set, item, mode) {
  const res = await fetch(`${BASE}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-chat-eval-mode': mode, ...(set.site ? { 'x-chat-site': set.site } : {}) },
    body: JSON.stringify({ q: item.q, path: item.path ?? set.path ?? '/' }),
  });
  if (!res.ok) throw new Error(`${res.status} for "${item.q}"`);
  const j = await res.json();
  return { key: j.answer?.kind === 'faq' ? j.answer.key : null, kind: j.answer?.kind, confidence: j.answer?.confidence };
}

function score(expect, got) {
  const ok = (Array.isArray(expect) ? expect : [expect]);
  if (ok.includes(got.key) && (got.key !== null || got.kind !== 'faq')) return got.key === null ? 'right-none' : 'right';
  if (got.key !== null) return 'wrong';
  return 'missed';
}

let failed = false;
for (const name of names) {
  const set = JSON.parse(readFileSync(path.join(process.cwd(), 'tests/fixtures/eval', `${name}.json`), 'utf8'));
  const totals = { words: {}, meaning: {} };
  const rows = [];
  for (const item of set.questions) {
    const row = { q: item.q, expect: item.expect };
    for (const mode of ['words', 'meaning']) {
      const got = await ask(set, item, mode);
      const s = score(item.expect, got);
      totals[mode][s] = (totals[mode][s] ?? 0) + 1;
      row[mode] = `${s}${got.key ? ` (${got.key} ${got.confidence})` : got.kind === 'page' ? ' (page)' : ''}`;
    }
    rows.push(row);
  }
  const n = set.questions.length;
  const pct = (x) => `${Math.round(((x ?? 0) / n) * 100)}%`;
  console.log(`\n${name}: ${n} questions`);
  console.log('             right   right "none"   wrong answer   missed');
  for (const mode of ['words', 'meaning']) {
    const t = totals[mode];
    console.log(`  ${mode.padEnd(9)}  ${pct(t.right).padStart(5)}   ${pct(t['right-none']).padStart(12)}   ${pct(t.wrong).padStart(12)}   ${pct(t.missed).padStart(6)}`);
  }
  for (const r of rows) if (verbose || r.words !== r.meaning) console.log(`  "${r.q}" expect ${JSON.stringify(r.expect)}\n      words:   ${r.words}\n      meaning: ${r.meaning}`);
  if ((totals.meaning.wrong ?? 0) > (totals.words.wrong ?? 0)) failed = true;
}
if (failed) {
  console.error('\nMeaning gave more wrong answers than words on at least one set.');
  process.exitCode = 1;
}
