// Migration 048 indexes events by kind and time (#167) and changes nothing else, so a rollback works. Run: npm test
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const dir = 'netlify/database/migrations';
const mig = readFileSync(`${dir}/048_events_kind_index.sql`, 'utf8');
const statements = mig
  .split('\n')
  .filter((l) => !l.trim().startsWith('--'))
  .join('\n')
  .split(';')
  .map((s) => s.trim().replace(/\s+/g, ' '))
  .filter(Boolean);

assert.deepEqual(statements, ['create index if not exists events_kind_at_idx on events (kind, at desc)'], 'one new index, nothing else');
assert.equal(readdirSync(dir).filter((f) => f.startsWith('048_')).length, 1, 'one migration numbered 048');

// The admin queries it serves filter on kind and a time range or order by at
assert.match(readFileSync('src/app/admin/email/page.tsx', 'utf8'), /from events where kind = 'bot_check_failed' and at > /);
assert.match(readFileSync('src/app/admin/motiv/support/page.tsx', 'utf8'), /from events where kind = 'support_dates_set' order by at desc/);

console.log('events-kind-index: ok');
