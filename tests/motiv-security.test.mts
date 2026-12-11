// Motiv security and data sheet (#133): /motiv/security lists every outbound connection the
// Motiv app makes, agrees with /motiv/privacy, is linked from the Motiv pages and prints cleanly.
// The connection list was checked against Emruz/motiv main; update both pages when Motiv adds one.
// Run: npm test
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(p, 'utf8');
const PAGE = 'src/app/motiv/security/page.tsx';
assert.ok(existsSync(PAGE), '/motiv/security exists');

const sheet = read(PAGE);
const privacy = read('src/app/motiv/privacy/page.tsx');

// Every outbound host found in the Motiv code is on the sheet
for (const host of [
  'emruz.com',
  'api.github.com',
  'huggingface.co',
  'github.com',
  'login.microsoftonline.com',
  'graph.microsoft.com',
  'accounts.google.com',
  'www.googleapis.com',
  'gravatar.com',
  'linkedin.com',
  'OpenAI',
  'Anthropic',
  'Groq',
  'OpenRouter',
]) {
  assert.ok(sheet.includes(host), `the sheet lists ${host}`);
}

// What the sheet promises, and the privacy policy says the same
for (const [re, what] of [
  [/No audio is sent anywhere/, 'no audio leaves the computer'],
  [/No analytics/, 'no analytics'],
  [/Pro check-in to emruz\.com[\s\S]*update check to emruz\.com \(GitHub only if[\s\S]*upgrade result after an update installs/, 'what a local-only setup sends (#166)'],
  [/emruz\.com \(update check\)[\s\S]*no IP address/, 'update checks go to emruz.com and keep no IP (#166)'],
  [/emruz\.com \(upgrade result\)/, 'upgrade results (#166)'],
  [/doesn&apos;t encrypt its own files/, 'encryption at rest stated plainly'],
  [/API keys[\s\S]*not in the system keychain/, 'where API keys are stored'],
  [/SHA-256 hash of the email address/, 'Gravatar sends only a hash'],
  [/Check for updates automatically/, 'how to turn off the update check'],
  [/com\.pirooz\.motiv/, 'the data folder'],
] as const) {
  assert.match(sheet, re, `the sheet covers ${what}`);
}
for (const [re, what] of [
  [/asks emruz\.com for a newer version[\s\S]*api\.github\.com/, 'update check to emruz.com, GitHub as fallback (#166)'],
  [/doesn&apos;t store your IP address/, 'no IP stored for update checks (#166)'],
  [/Check for updates automatically/, 'how to turn off the update check'],
  [/gravatar\.com[\s\S]*SHA-256 hash of the email address/, 'Gravatar'],
  [/Find on LinkedIn/, 'LinkedIn'],
  [/participant names/, 'participant names to the AI provider'],
  [/doesn&apos;t encrypt/, 'no encryption at rest'],
  [/href="\/motiv\/security"/, 'a link to the sheet'],
] as const) {
  assert.match(privacy, re, `/motiv/privacy covers ${what}`);
}
// Motiv reads Teams attendance reports, not Teams transcripts; voiceprints are in Settings > Contacts.
assert.doesNotMatch(privacy, /Teams transcripts/, 'no claim that Motiv reads Teams transcripts');
assert.doesNotMatch(privacy, /Settings &gt; Meetings/, 'voiceprints are deleted in Settings > Contacts');
// Motiv 0.38.0 (#159): each voiceprint sample keeps a short local clip; 24 newest samples; no delete all.
const flat = privacy.replace(/\s+/g, ' ');
assert.match(flat, /keeps a short voice clip \(at most 12 seconds of that sample, never the whole recording\)/, 'voiceprint samples keep short clips');
assert.match(flat, /Voiceprints and their clips are biometric data; they are stored only in Motiv&apos;s local database and never uploaded/, 'clips stay local');
assert.match(flat, /keeps its 24 newest samples/, 'a voiceprint keeps its 24 newest samples');
assert.match(flat, /deletes a voiceprint sample, a voiceprint, or a contact with its voiceprint, and their voice clips with them/, 'deleting removes clips');
assert.doesNotMatch(flat, /one or all/, 'no delete all voiceprints');

// The lease length comes from the setting that issues leases, not typed copy
assert.match(sheet, /motivLeaseDays/, 'offline days come from the lease setting');
assert.doesNotMatch(sheet, /\b14 days\b/, 'no hard-coded lease length');

// The home privacy card names participant names like the policy
assert.match(read('src/content/products.ts'), /transcript text, participant names and your Assistant questions/);

// Linked from /motiv, /motiv/privacy, the footer, the legal sidebar, site search and the sitemap
assert.match(read('src/app/motiv/page.tsx'), /href="\/motiv\/security"/, '/motiv links the sheet');
const motivPage = read('src/app/motiv/page.tsx');
const faq = motivPage.slice(motivPage.indexOf('<section id="faq"'));
assert.ok(faq.length > 100, '/motiv has a Questions section with id="faq"');
assert.match(motivPage, /\{ label: 'Questions', href: '#faq' \}/, 'the /motiv section links include Questions');
assert.match(faq, /Can my security team review it\?[\s\S]*href="\/motiv\/security"/, 'the /motiv FAQ links the sheet');
assert.match(faq, /up to \{leaseDays\} days/, 'the FAQ offline period follows the lease setting');
assert.match(read('src/components/Footer.tsx'), /href: '\/motiv\/security'/, 'footer links the sheet');
assert.match(read('src/components/LegalPage.tsx'), /href: '\/motiv\/security'/, 'legal sidebar links the sheet');
assert.match(read('src/content/navigation.ts'), /href: '\/motiv\/security'/, 'site search knows the sheet');
assert.match(read('src/app/sitemap.ts'), /\/motiv\/security/, 'sitemap lists the sheet');

// Print-friendly: the page is a print sheet and the print rules hide the site around it
assert.match(sheet, /className="print-sheet"/, 'the page is marked as a print sheet');
const css = read('src/app/globals.css');
assert.match(css, /@media print[\s\S]*body:has\(\.print-sheet\) > :not\(main\)/, 'print hides header, footer and widgets');

console.log('motiv security sheet ok');
