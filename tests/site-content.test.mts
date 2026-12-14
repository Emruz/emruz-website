// Site content rules for navigation, managed security and contact links. Run: npm test
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { mainNav } from '../src/content/navigation.ts';
import { MANAGED_SECURITY_CARD, POWERED_BY, addOnLines, capabilities } from '../src/content/packages.ts';

// Changelog has a section for the current release (#52), named vYY.MM.# by scripts/release-name.sh (#129)
const release = execFileSync('bash', ['scripts/release-name.sh'], { encoding: 'utf8' }).trim();
const legacy = `v${JSON.parse(readFileSync('package.json', 'utf8')).version.replace(/\.0$/, '')}`;
const changelog = readFileSync('CHANGELOG.md', 'utf8');
// Escape every regex character, backslash included (CodeQL js/incomplete-sanitization)
const hasSection = (name: string) => new RegExp(`^## ${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'm').test(changelog);
// Until the first vYY.MM.# bump, package.json still holds the old YYYYMM.#.0 form
assert.ok(hasSection(release) || (/^v\d{6}\./.test(legacy) && hasSection(legacy)), `CHANGELOG.md needs ## ${release}`);

// Business menu (was Services, renamed For businesses in #113): links to /services and All services comes first (#54)
const services = mainNav.find((g) => g.label === 'For businesses');
assert.ok(services?.children?.length);
assert.equal(services.href, '/services');
assert.equal(services.overview?.href, '/services');

// Individual services: every line has a page and a glossary line, none called an add-on (#55, #56)
assert.deepEqual(addOnLines.map((l) => l.slug).sort(), ['DRM', 'DSB', 'PSA', 'SPM', 'ZTI', 'ZTNA']);
for (const l of addOnLines) {
  assert.ok(l.path && l.brief, `${l.slug} needs a path and a brief`);
}
for (const [code, c] of Object.entries(capabilities)) {
  assert.doesNotMatch(c.description, /add-on/i, `${code} still says add-on`);
}
assert.doesNotMatch(services.children!.map((c) => c.description ?? '').join(' '), /add-on/i);

// Pages: every Schedule link opens the contact form with a topic (#57), and the home
// assessment tiles have no Learn More buttons (#53)
const files: string[] = [];
const walk = (dir: string) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (p.endsWith('.tsx')) files.push(p);
  }
};
walk('src/app');
walk('src/components');
for (const f of files) {
  if (/\/(admin|workbench|contact)\//.test(f)) continue;
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(/label: '([^']*Schedule[^']*)',\s*href: ([^}\n]+)/g)) {
    assert.match(m[2], /\/contact\?topic=/, `${f}: "${m[1]}" should open /contact?topic=`);
  }
}
assert.doesNotMatch(readFileSync('src/app/page.tsx', 'utf8'), /Learn More/, 'home has no Learn More buttons (#53, #113)');

// The Services page uses the shared Managed Security tile (#67); home links to it from For businesses (#113)
for (const f of ['src/app/services/page.tsx']) {
  const src = readFileSync(f, 'utf8');
  assert.match(src, /\{ icon: ShieldCheck, \.\.\.MANAGED_SECURITY_CARD \}/, `${f}: Managed Security tile should use MANAGED_SECURITY_CARD`);
  assert.doesNotMatch(src, /title: 'Managed Security'/, `${f}: no second copy of the Managed Security tile`);
}
assert.equal(MANAGED_SECURITY_CARD.note, POWERED_BY);
assert.equal(MANAGED_SECURITY_CARD.ctaStyle, 'link');
assert.match(readFileSync('src/app/page.tsx', 'utf8'), /href: '\/services\/managed-security\/compare'/, 'home links to managed security');

// Kits have a top-level page in the nav, footer and sitemap (#68)
assert.ok(mainNav.find((g) => g.label === 'Products')?.children?.some((c) => c.href === '/kits'), 'kits in the Products menu');
assert.match(readFileSync('src/components/Footer.tsx', 'utf8'), /href: '\/kits'/);
assert.match(readFileSync('src/app/sitemap.ts', 'utf8'), /\/kits`/);

console.log('site content tests passed');
