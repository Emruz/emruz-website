// Automatic renewal disclosures (California automatic renewal law, AB 2863) on every subscription checkout,
// the renewal line in acknowledgment emails, and the late-payment refund notice before a lifetime payment.
// Run: node --conditions=react-server --experimental-strip-types tests/renewal.test.mts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const core = await import('../src/lib/server/renewal-core.ts');
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

const c = core.renewalConsent('month', 'https://emruz.test');
assert.deepEqual(c.consent_collection, { terms_of_service: 'required' }, 'a box the buyer must tick');
assert.match(c.termsAcceptance.message, /renews automatically every month at the price shown, plus any tax, until I cancel/);
assert.match(c.termsAcceptance.message, /\[terms of service\]\(https:\/\/emruz\.test\/terms\)/);
assert.match(c.termsAcceptance.message, /cancel any time from my account at https:\/\/emruz\.test\/motiv\/account/);
assert.ok(c.termsAcceptance.message.length <= 1200, "within Stripe's custom text limit");
assert.match(core.renewalConsent('year', 'https://emruz.test').termsAcceptance.message, /every year/);
assert.match(core.renewalLine('year', 'https://emruz.test'), /renews automatically every year until you cancel\. Cancel any time from your account at https:\/\/emruz\.test\/motiv\/account/);

// Every subscription checkout asks for it; one-time and lifetime payments don't renew, so they don't
for (const f of ['src/app/api/motiv/checkout/route.ts', 'src/app/api/kits/checkout/route.ts', 'src/app/api/suite/checkout/route.ts']) {
  const s = read(f);
  assert.match(s, /renewalConsent\(/, `${f} asks for consent to the renewal terms`);
  assert.match(s, /terms_of_service_acceptance: renewal\.termsAcceptance/, `${f} labels the box with the renewal terms`);
}
assert.match(read('src/app/api/motiv/checkout/route.ts'), /const renewal = lifetime \? null :/);
assert.match(read('src/app/api/kits/checkout/route.ts'), /const renewal = subscription \?/);
// Acknowledgment emails say how to cancel
assert.match(read('src/lib/server/stripe.ts'), /plan === 'lifetime' \? '' : ` \$\{renewalLine\(/);
assert.match(read('src/lib/server/kits/sales.ts'), /\$\{renewalLine\(plan === 'month'/);

// A late lifetime payment's refund is said before payment, beside Stripe's pay button
const holds = await import('../src/lib/server/lifetime-holds-core.ts');
assert.match(holds.holdText(new Date('2027-01-01T15:47:30Z')), /If you pay later and the last places have sold, we refund you in full automatically\./);

// EULA names every connection Motiv makes, and the terms give EU and UK consumers their withdrawal right and home courts
const eula = read('src/app/motiv/eula/page.tsx').replace(/\s+/g, ' ');
assert.match(eula, /A lifetime plan doesn&apos;t pause\./);
assert.match(eula, /check for updates \(you can turn this off in About Motiv\)/);
assert.match(eula, /crash report, problem report or feature suggestion only when you choose to/);
const tos = read('src/app/terms/page.tsx').replace(/\s+/g, ' ');
assert.match(tos, /Consumers in the EU and the UK have a legal right to withdraw/);
assert.match(tos, /you can bring a claim in the courts there/);

console.log('renewal tests passed');
