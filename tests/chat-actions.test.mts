// Chat bot actions (#95): known actions, what each visitor is offered, and yes-first wiring.
// Run: node --conditions=react-server --experimental-strip-types tests/chat-actions.test.mts
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const { ACTIONS, checkFaq, isKnownAction, loadFaqDir, offerActions } = await import('../src/lib/server/chat/core.ts');
const { signInHref } = await import('../src/lib/signin-next.ts');
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const flat = (s: string) => s.replace(/\s+/g, ' ');

// ---------- Registry ----------
for (const id of ['self-assessment', 'motiv-pricing', 'kits-pricing', 'subscriptions', 'request-call']) assert.ok(isKnownAction(id), id);
assert.ok(isKnownAction('page:/services/vciso'));
assert.ok(isKnownAction('page:/kits#pricing'));
for (const bad of ['nope', 'page:', 'page:https://evil.example', 'page://evil.example', 'page:/a b', '__proto__', 'constructor', 'toString']) {
  assert.ok(!isKnownAction(bad), bad);
}
for (const [id, d] of Object.entries(ACTIONS)) {
  assert.match(d.href, /^\/[A-Za-z0-9/_#?=&.-]*$/, `${id} links inside the site`);
  assert.match(d.prompt, /\?$/, `${id} asks first`);
  const page = d.href.split(/[?#]/)[0];
  assert.ok(existsSync(fileURLToPath(new URL(`../src/app${page}/page.tsx`, import.meta.url))), `${id} opens a page that exists (${page})`);
}
assert.equal(ACTIONS.subscriptions.signedIn, true);
assert.equal(checkFaq({ key: 'k', question: 'Q', answer: 'A', actions: ['open-the-pod-bay-doors'] }).ok, false, 'unknown actions are rejected');

// ---------- What is offered ----------
{
  const signedOut = offerActions(['motiv-pricing', 'subscriptions', 'bogus', 'motiv-pricing', 'page:/kits'], { signedIn: false }, signInHref);
  assert.deepEqual(signedOut.map((a) => a.id), ['motiv-pricing', 'subscriptions', 'page:/kits'], 'unknown and repeated actions dropped');
  const subs = signedOut.find((a) => a.id === 'subscriptions')!;
  assert.equal(subs.href, '/signin?next=%2Fmotiv%2Faccount', 'signed out: sign in, then back to subscriptions');
  assert.equal(subs.label, 'Sign in');
  assert.equal(signedOut.find((a) => a.id === 'page:/kits')!.href, '/kits');
  const signedIn = offerActions(['subscriptions'], { signedIn: true }, signInHref);
  assert.equal(signedIn[0].href, '/motiv/account');
  assert.equal(signedIn[0].label, 'Open my subscriptions');
  assert.equal(offerActions(['request-call'], { signedIn: false }, signInHref)[0].form, 'call');
  assert.equal(offerActions(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((p) => `page:/${p}`), { signedIn: true }, signInHref).length, 5, 'at most five');
}

// ---------- Seeded FAQs ----------
{
  const { faqs, problems } = loadFaqDir(fileURLToPath(new URL('../content/faq', import.meta.url)));
  assert.deepEqual(problems, []);
  const used = new Set(faqs.flatMap((f) => f.actions));
  for (const id of ['self-assessment', 'motiv-pricing', 'kits-pricing', 'subscriptions', 'request-call']) assert.ok(used.has(id), `an FAQ offers ${id}`);
}

// ---------- Wiring ----------
{
  const faq = flat(read('src/lib/server/chat/faq.ts'));
  assert.match(faq, /actions: offerActions\(f\.actions, who, signInHref\)/, 'actions resolved per visitor on the server');
  const route = flat(read('src/app/api/chat/route.ts'));
  assert.match(route, /logOffered\(log, reply\.answer\.actions\.map\(\(a\) => a\.id\)\)/, 'offered actions are logged');
  const widget = flat(read('src/components/ChatWidget.tsx'));
  assert.match(widget, /onClick=\{\(\) => accept\(x\)\}/, 'an action runs only from its yes button');
  assert.match(widget, /kind: 'action_accepted', target: x\.id/, 'acceptance is logged');
  assert.match(widget, /No thanks/);
  assert.doesNotMatch(widget, /useEffect\([^)]*router\.push/, 'nothing navigates on its own');
}

console.log('chat-actions tests passed');
