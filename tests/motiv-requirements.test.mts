// Motiv system requirements on the download page (#134). Run: npm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MOTIV_BELOW_MINIMUM, MOTIV_REQUIREMENTS, MOTIV_SYSTEMS } from '../src/content/motiv-requirements.ts';

const row = (label: string) => MOTIV_REQUIREMENTS.find((r) => r.label === label);
assert.deepEqual(row('Memory (RAM)'), { label: 'Memory (RAM)', minimum: '8 GB', recommended: '16 GB' });
assert.deepEqual(row('Free disk space'), { label: 'Free disk space', minimum: '5 GB', recommended: '15 GB' });
assert.deepEqual(row('Summary model'), { label: 'Summary model', minimum: 'Qwen 3.5 2B or 4B', recommended: 'Qwen 3.5 9B' });

const systems = Object.fromEntries(MOTIV_SYSTEMS.map((o) => [o.name, o.versions]));
assert.match(systems.Mac, /macOS 14\.2 or later/);
assert.match(systems.Mac, /Apple Silicon/);
assert.match(systems.Mac, /Intel/);
assert.match(systems.Windows, /Windows 10 or 11 \(x64\)/);
assert.match(systems.Linux, /x64/);
assert.match(systems.Linux, /Ubuntu 22\.04/);
assert.match(systems.Linux, /Debian 12/);

assert.match(MOTIV_BELOW_MINIMUM, /local summaries are unavailable/);
assert.match(MOTIV_BELOW_MINIMUM, /cloud providers still work/);
assert.match(MOTIV_BELOW_MINIMUM, /another computer/);

const all = JSON.stringify([MOTIV_REQUIREMENTS, MOTIV_SYSTEMS, MOTIV_BELOW_MINIMUM]);
assert.ok(!all.includes('—'), 'no em dashes');

const page = readFileSync(new URL('../src/app/motiv/download/page.tsx', import.meta.url), 'utf8');
assert.match(page, /id="requirements"/, 'the download page has a requirements section to link to');
assert.match(page, /MOTIV_REQUIREMENTS\.map/, 'the page lists every requirement row');
assert.match(page, /MOTIV_SYSTEMS\.map/, 'the page lists every supported system');
assert.match(page, /MOTIV_BELOW_MINIMUM/);
assert.match(page, /href="#requirements"/, 'the download step links to the requirements');
console.log('motiv-requirements: ok');
