// emruz-brand (#101): the assistant name and the emruz.com brand come from the vendor/emruz-brand
// submodule at build time, never typed in src. This file is the CI grep check for the name.
// Run: node --conditions=react-server --experimental-strip-types tests/brand.test.mts
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');

// ---------- Submodule ----------
const gitmodules = read('.gitmodules');
assert.match(gitmodules, /\[submodule "vendor\/emruz-brand"\]\s+path = vendor\/emruz-brand\s+url = https:\/\/github\.com\/Emruz\/emruz-brand\.git/);
const shared = JSON.parse(read('vendor/emruz-brand/shared.json'));
const brandJson = JSON.parse(read('vendor/emruz-brand/products/emruz/brand.json'));
assert.ok(typeof shared.assistant_name === 'string' && shared.assistant_name.length > 0, 'shared.json has assistant_name');

// ---------- src/lib/brand.ts reads the JSON ----------
const { ASSISTANT_NAME, BRAND, BRAND_NAME } = await import('../src/lib/brand.ts');
assert.equal(ASSISTANT_NAME, shared.assistant_name);
assert.equal(BRAND_NAME, brandJson.customer);
assert.deepEqual(BRAND, brandJson);
assert.doesNotMatch(read('src/lib/brand.ts'), /fetch\(/, 'no runtime fetch');

// ---------- No hard-coded assistant name anywhere in src ----------
const NAME = new RegExp(`\\b${ASSISTANT_NAME.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
const hits: string[] = [];
const walk = (dir: string) => {
  for (const e of readdirSync(path.join(root, dir))) {
    const rel = path.join(dir, e);
    if (statSync(path.join(root, rel)).isDirectory()) walk(rel);
    else if (/\.(ts|tsx|mts|js|mjs|css|md|json)$/.test(e)) {
      read(rel).split('\n').forEach((line, i) => { if (NAME.test(line)) hits.push(`${rel}:${i + 1}`); });
    }
  }
};
walk('src');
assert.deepEqual(hits, [], `assistant name typed in src (use ASSISTANT_NAME from src/lib/brand.ts): ${hits.join(', ')}`);

// ---------- Where the name shows ----------
// emruz.com's own default bot shows the brand name; other bots and other sites keep theirs
const host = read('src/lib/server/chat-host.ts');
assert.match(host, /siteName: BRAND_NAME,\n  assistantName: ASSISTANT_NAME,/);
const { brandedBots } = await import('../src/modules/chat/routing.ts');
const bots = [{ key: 'questions', name: 'Questions' }, { key: 'support', name: 'Support' }];
assert.deepEqual(brandedBots(bots, 'questions', ASSISTANT_NAME).map((b) => b.name), [ASSISTANT_NAME, 'Support']);
assert.equal(brandedBots(bots, null, ASSISTANT_NAME), bots, 'not the host site: names unchanged');
assert.equal(brandedBots(bots, 'questions', null), bots, 'a host without an assistant name: names unchanged');
const botsTs = read('src/modules/chat/bots.ts');
assert.match(botsTs, /brandedBots\(bots, site\.key === siteKey\(\) \? \(d\?\.key \?\? null\) : null, assistantName\(\)\)/);
assert.match(read('src/modules/chat/org-settings.ts'), /shownName: hostDefault && name \? name : null/);
assert.match(read('src/app/chat-admin/BotForm.tsx'), /The chat shows \{bot\.shownName\}, the assistant name from emruz-brand/);
for (const f of ['src/app/page.tsx', 'src/content/products.ts']) assert.match(read(f), /\$\{ASSISTANT_NAME\} answering/, `${f} screenshot alt`);

// ---------- Site tokens still match brand.json (drift check) ----------
const css = read('src/app/globals.css');
const token = (name: string) => css.match(new RegExp(`--color-${name}:\\s*(#[0-9A-Fa-f]{6})`))?.[1]?.toUpperCase();
const pairs: [string, string][] = [['primary', 'primary'], ['accent', 'accent'], ['dark', 'dark'], ['text', 'heading'], ['body', 'body'], ['muted', 'muted'], ['background', 'page'], ['light', 'surface-tint']];
for (const [b, c] of pairs) assert.equal(token(c), String(brandJson.colors[b]).toUpperCase(), `--color-${c} matches brand.json colors.${b}`);
const bodyRule = css.match(/\nbody\s*\{([^}]*)\}/)?.[1] ?? '';
assert.equal(bodyRule.match(/font-family:\s*([^;]+);/)?.[1].trim(), brandJson.web.font_stack.body, 'body rule uses brand.json web.font_stack.body');
assert.match(css, new RegExp(`--font-sans:\\s*"${brandJson.fonts.heading.web}",`), 'headings use brand.json fonts.heading first');

// ---------- CI and ship ----------
for (const wf of ['.github/workflows/checks.yml', '.github/workflows/security.yml']) {
  assert.match(read(wf), /submodules: true/, `${wf} checks out the submodule`);
}
assert.match(read('.github/workflows/checks.yml'), /run: scripts\/brand-pin\.sh\n/, 'CI warns when the pin is behind');
assert.match(read('scripts/ship.sh'), /scripts\/brand-pin\.sh --strict \|\| fail/, 'ship fails when the pin is behind');
const pin = read('scripts/brand-pin.sh');
assert.match(pin, /gh release view --repo "\$REPO" --json tagName --jq \.tagName/);
assert.match(pin, /::warning/);
assert.match(read('docs/brand.md'), /## Bump the pin/);

console.log('brand tests passed');
