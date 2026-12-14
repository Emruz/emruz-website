// Home page UX fixes from the 12 December review (#181): FAQ order, footer Services link, 44px phone targets.
// Run: npm test
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const home = read('src/app/page.tsx');
const footer = read('src/components/Footer.tsx');

// ---------- FAQ: "Can I start for free?" first ----------
const faqBlock = home.slice(home.indexOf('const faq = ['), home.indexOf('];', home.indexOf('const faq = [')));
const faqQs = [...faqBlock.matchAll(/q: '([^']+)'/g)].map((m) => m[1]);
assert.equal(faqQs[0], 'Can I start for free?', 'free question first in the list');
assert.match(home, /const questions = \[faq\[0\], /, 'rendered questions start with faq[0]');

// ---------- Footer: Products (own software) and Services (three links), no acronym columns ----------
const servicesCol = footer.slice(footer.indexOf('services: ['), footer.indexOf('],', footer.indexOf('services: [')));
assert.deepEqual([...servicesCol.matchAll(/label: '([^']+)'/g)].map((m) => m[1]), ['All services', 'Assessments', 'Managed Security']);
assert.match(footer, />Services<\/h3>/);
assert.doesNotMatch(footer, /Individual Services/);
assert.doesNotMatch(footer, /href: '\/(products|services\/managed-security)\/(edr|mdr|xdr|ddr|spm|zti|ztna|psa|drm|dsb)'/, 'no acronym service links');
assert.doesNotMatch(footer, /href: '\/services\/[a-z-]+'/, 'no individual consulting service links');
const footerLinks = (footer.match(/href: '/g) ?? []).length;
assert.ok(footerLinks <= 15, `footer has ${footerLinks} links in its lists`);
for (const href of new Set(footer.match(/href: '[^']+'/g))) {
  assert.equal(footer.split(href).length - 1, 1, `${href} listed once`);
}

// Products column lists only Emruz's own software
const productsCol = footer.slice(footer.indexOf('products: ['), footer.indexOf('],', footer.indexOf('products: [')));
assert.deepEqual([...productsCol.matchAll(/href: '([^']+)'/g)].map((m) => m[1]), ['/products', '/motiv', '/kits', '/suite'], 'overview first (#186)');
assert.match(footer, />Products<\/h3>/);
assert.doesNotMatch(footer, /Resources/);

// ---------- Phone tap targets: at least 44px (min-h-11) ----------
assert.match(home, /<summary className="[^"]*\bmin-h-11\b/, 'FAQ rows');
const business = home.slice(home.indexOf('business-heading'), home.indexOf('faq-heading'));
assert.match(business, /<Link href=\{b\.href\} className="[^"]*\binline-flex min-h-11\b/, 'For businesses links');
assert.match(home, /href="\/motiv#privacy" className="[^"]*\binline-flex min-h-11\b/, 'Motiv privacy details');

// ---------- Cookie banner: both choices have the same style and size ----------
const banner = read('src/components/CookieBanner.tsx');
const buttons = [...banner.matchAll(/<button[\s\S]*?className=\{?"?([^}">]+)[}"][\s\S]*?>\s*([A-Z][a-z ]+?)\s*<\/button>/g)].map((m) => [m[2], m[1]]);
assert.deepEqual(buttons.map((b) => b[0]), ['Necessary only', 'Allow all']);
assert.equal(buttons[0][1], buttons[1][1], 'same class for both choices');
assert.doesNotMatch(banner, /bg-primary/, 'neither choice is the filled button');

// ---------- Privacy section heading names Motiv (copy-review 2026-12-12-home-privacy) ----------
const privacySection = home.slice(home.indexOf('privacy-heading'), home.indexOf('business-heading'));
assert.match(privacySection, />What Motiv keeps on your computer and what it sends<\/h2>/);
assert.doesNotMatch(home, /What stays on your device/);

// ---------- Motiv in the first screen: summary and assistant panes, preloaded ----------
const heroSection = home.slice(home.indexOf('<section aria-labelledby="hero-heading"'), home.indexOf('</section>'));
assert.match(heroSection, /<Image\s+src="\/home\/motiv-hero\.png"\s+width=\{856\}\s+height=\{668\}/);
assert.match(heroSection, /alt=\{`Motiv showing the AI summary[^`]+\$\{ASSISTANT_NAME\}[^`]+`\}/);
assert.match(heroSection, /\bpreload\b/);
assert.match(heroSection, /lg:grid-cols-2/, 'right half from 1024px');
const png = readFileSync(new URL('../public/home/motiv-hero.png', import.meta.url));
assert.equal(png.readUInt32BE(16), 856);
assert.equal(png.readUInt32BE(20), 668);
assert.ok(existsSync(new URL('../public/home/motiv.png', import.meta.url)), 'product cards keep the full screenshot');

console.log('home ux tests passed');
