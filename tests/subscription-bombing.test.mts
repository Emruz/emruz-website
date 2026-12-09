// Stop subscription bombing (#149, #150): bot check on public forms, one confirmation per address a week,
// email log and daily budget, quieter sign-in. Run: npm test
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { MAX_AGE_MS, MAX_NUMBER, MIN_FILL_MS, makeChallenge, parseSolution, verifySolution } from '../src/lib/server/bot-check-core.ts';
import { CONFIRM_RESEND_DAYS, LOW_PRIORITY, decide, recipientHash } from '../src/lib/server/email-core.ts';
import { SETTINGS, resolveSettings, checkSetting, settingDef } from '../src/lib/server/settings-core.ts';

const read = (p: string) => readFileSync(p, 'utf8');
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const SECRET = 'test-bot-check-secret';
const T = Date.parse('2026-12-08T18:00:00Z');

function solve(c: { salt: string; challenge: string; max: number; signature: string }) {
  for (let n = 0; n <= c.max; n++) if (sha(c.salt + n) === c.challenge) return { salt: c.salt, challenge: c.challenge, number: n, signature: c.signature };
  throw new Error('unsolved');
}

// ---------- Bot check core ----------
{
  const c = makeChallenge(SECRET, T, 500);
  assert.match(c.salt, new RegExp(`\\?t=${T}$`), 'the issue time is in the salt');
  const s = solve(c);
  assert.deepEqual(verifySolution(SECRET, s, T + 5_000), { ok: true, challenge: c.challenge });
  assert.deepEqual(verifySolution(SECRET, s, T + MIN_FILL_MS - 1), { ok: false, reason: 'too-fast' }, 'minimum fill time');
  assert.deepEqual(verifySolution(SECRET, s, T + MAX_AGE_MS + 1), { ok: false, reason: 'expired' });
  assert.deepEqual(verifySolution('another-secret', s, T + 5_000), { ok: false, reason: 'signature' }, 'signed by this server only');
  assert.deepEqual(verifySolution(SECRET, { ...s, number: s.number + 1 }, T + 5_000), { ok: false, reason: 'answer' });
  assert.deepEqual(verifySolution(SECRET, { ...s, number: MAX_NUMBER + 1 }, T + 5_000), { ok: false, reason: 'answer' });
  // A forged time in the salt changes the hash, so it fails the answer check
  assert.equal(verifySolution(SECRET, { ...s, salt: s.salt.replace(String(T), String(T - 60_000)) }, T + 5_000).ok, false);
  assert.deepEqual(verifySolution(SECRET, null, T), { ok: false, reason: 'missing' });
  assert.equal(parseSolution(JSON.stringify(s))?.number, s.number);
  for (const bad of [undefined, '', 'x', '{}', JSON.stringify({ ...s, number: -1 }), JSON.stringify({ ...s, number: 1.5 }), 'x'.repeat(2000), 42]) {
    assert.equal(parseSolution(bad), null, `rejects ${String(bad).slice(0, 20)}`);
  }
  assert.equal(makeChallenge(SECRET).max, MAX_NUMBER);
  assert.ok(MAX_NUMBER <= 100_000, 'a phone solves it in a second or two');
}

// ---------- passesBotCheck: honeypot, answer, one use ----------
{
  const used = new Set<string>();
  (globalThis as Record<string, unknown>).__bc = used;
  const fake = (code: string) => ({ url: `data:text/javascript,${encodeURIComponent(code)}`, shortCircuit: true });
  registerHooks({
    resolve(spec, ctx, next) {
      if (ctx.parentURL?.includes('/src/lib/server/bot-check.ts')) {
        if (spec === './db') return fake(`export const db = () => async (strings, ...values) => { const u = globalThis.__bc; const k = values[0]; if (u.has(k)) return []; u.add(k); return [{ key: k }]; };`);
        if (spec === './config') return fake(`export const IS_PROD = false;`);
        if (spec === './bot-check-core') return next('./bot-check-core.ts', ctx);
      }
      return next(spec, ctx);
    },
  });
  const LINK = 'test-link-signing-secret-0123456789abcdef';
  process.env.LINK_SIGNING_SECRET = LINK;
  const { passesBotCheck, newChallenge } = await import('../src/lib/server/bot-check.ts');
  const c = newChallenge();
  const s = solve(c);
  // Pretend it was issued 5 seconds ago: rebuild with the same derived key at an earlier time
  const key = (await import('node:crypto')).createHmac('sha256', LINK).update('bot-check-key').digest('hex');
  const old = solve(makeChallenge(key, Date.now() - 5_000));
  const form = (o: Record<string, string>) => ({ get: (k: string) => o[k] ?? null });
  assert.equal(await passesBotCheck(form({ bot_check: JSON.stringify(old) })), true, 'a solved, fresh challenge passes');
  assert.equal(await passesBotCheck(form({ bot_check: JSON.stringify(old) })), false, 'the same answer twice fails');
  assert.equal(await passesBotCheck(form({ bot_check: JSON.stringify(s) })), false, 'too fast fails');
  const other = solve(makeChallenge(key, Date.now() - 5_000));
  assert.equal(await passesBotCheck(form({ bot_check: JSON.stringify(other), website: 'spam.example' })), false, 'honeypot fails');
  assert.equal(await passesBotCheck(form({})), false, 'no answer fails');
}

// ---------- Email decisions ----------
{
  assert.equal(decide('newsletter-confirm', 10, 80, false), 'send');
  assert.equal(decide('newsletter-confirm', 80, 80, false), 'held', 'low priority waits at the budget');
  assert.equal(decide('signin', 500, 80, false), 'send', 'sign-in links still go');
  for (const k of ['purchase', 'licence', 'account', 'contact', 'other'] as const) assert.equal(decide(k, 999, 80, false), 'send', k);
  for (const k of ['newsletter-confirm', 'waitlist-confirm', 'privacy-confirm', 'notice'] as const) assert.ok(LOW_PRIORITY.has(k), k);
  assert.ok(!LOW_PRIORITY.has('account'), 'account page requests always go');
  for (const k of ['chat', 'alert', 'signin', 'purchase', 'licence'] as const) assert.ok(!LOW_PRIORITY.has(k), `${k} always goes (review)`);
  assert.equal(decide('newsletter-confirm', 0, 80, true), 'duplicate', 'repeat confirmation skipped');
  assert.equal(decide('signin', 0, 0, false), 'send', 'a budget of 0 holds only low priority');
  assert.equal(CONFIRM_RESEND_DAYS, 7);
  assert.equal(recipientHash(' Ann@Example.com ', 'k'), recipientHash('ann@example.com', 'k'), 'hash ignores case and spaces');
  assert.notEqual(recipientHash('a@b.co', 'k'), recipientHash('a@b.co', 'other'), 'keyed, so a list of addresses alone cannot match it');
  assert.equal(recipientHash('a@b.co', 'k').length, 64);
}

// ---------- Daily budget setting ----------
{
  const def = settingDef('email_daily_budget')!;
  assert.equal(def.group, 'Email');
  assert.equal(def.env, undefined, 'a site setting, not an environment variable');
  assert.equal(resolveSettings({}).emailDailyBudget, 80, 'default under the free plan limit of 100');
  assert.equal(resolveSettings({ email_daily_budget: '300' }).emailDailyBudget, 300);
  assert.equal(checkSetting(def, '-1').ok, false);
  assert.ok(SETTINGS.includes(def));
}

// ---------- Forms use the bot check ----------
{
  for (const f of ['src/app/auth/email/route.ts', 'src/app/newsletter/actions.ts', 'src/app/waitlist/actions.ts', 'src/app/api/contact/route.ts', 'src/app/privacy/request/actions.ts']) {
    assert.match(read(f), /passesBotCheck\(/, `${f} checks for bots`);
  }
  for (const f of ['src/components/account/SignInOptions.tsx', 'src/app/insights/page.tsx', 'src/components/WaitlistForm.tsx', 'src/app/contact/client.tsx', 'src/app/privacy/request/page.tsx']) {
    assert.match(read(f), /<BotCheck\b/, `${f} has the bot check field`);
  }
  assert.match(read('src/app/contact/client.tsx'), /bot_check \}\)/, 'contact posts the answer');
  const signin = read('src/app/auth/email/route.ts');
  assert.match(signin, /purpose === 'claim' \|\| \(await passesBotCheck\(form\)\)/, 'signed-in claims skip it');
  assert.ok(signin.indexOf('email-ip:') < signin.indexOf('`email:${email}`'), 'IP limit before the address limit (review)');
  assert.match(signin, /rateLimit\(`email:\$\{email\}`, 5, 3600\)/, '5 sign-in links an hour per address');
  assert.match(signin, /rateLimit\(`email-day:\$\{email\}`, 10, 86_400\)/, '10 a day per address');
  const bot = read('src/lib/server/bot-check.ts');
  assert.match(bot, /on conflict \(key\) do nothing returning key/, 'a solved challenge works once, without a rate-limit alert');
  assert.match(bot, /LINK_SIGNING_SECRET/, 'no new environment variable');
  assert.ok(existsSync('src/app/api/bot-check/route.ts'));
  assert.match(read('src/app/api/bot-check/route.ts'), /'cache-control': 'no-store'/);
  const widget = read('src/components/BotCheck.tsx');
  assert.match(widget, /fetch\('\/api\/bot-check'/, 'challenge from this site only');
  assert.doesNotMatch(widget, /https?:\/\//, 'nothing from other domains');
  assert.doesNotMatch(widget, /\?t=/, 'timing from the browser clock, not the server time (review)');
  assert.match(widget, /performance\.now\(\)/);
  assert.match(widget, /if \(waiting\) return;/, 'a second click while waiting is ignored');
  assert.match(widget, /setFailed\(true\)/, 'a failed check shows an error instead of submitting');
  assert.doesNotMatch(widget, /submit anyway/);
  assert.doesNotMatch(read('package.json'), /altcha/, 'no new dependency');
}

// ---------- Confirmations once a week, logged, budgeted ----------
{
  assert.match(read('src/lib/server/newsletter.ts'), /kind: 'newsletter-confirm', oncePerDays: CONFIRM_RESEND_DAYS/);
  assert.match(read('src/lib/server/waitlist.ts'), /kind: 'waitlist-confirm', oncePerDays: CONFIRM_RESEND_DAYS, scope: product\.key/, 'per list (review)');
  assert.match(read('src/lib/server/waitlist.ts'), /created_at = case when waitlist\.confirmed_at is null then now\(\)/, 'purge counts from the latest request');
  assert.match(read('src/lib/server/newsletter.ts'), /created_at = case when newsletter_subscribers\.confirmed_at is null then now\(\)/);
  assert.match(read('src/lib/server/alerts.ts'), /kind: 'alert'/);
  assert.match(read('src/lib/server/chat-host.ts'), /kind: 'chat'/);
  const email = read('src/lib/server/email.ts');
  assert.match(email, /insert into email_log/);
  assert.match(email, /decide\(kind, today, settings\.emailDailyBudget, recent\)/);
  assert.match(email, /logAll\(chunk, 'sent'\)/, 'batches are logged too');
  assert.match(email, /from unnest\(\$\{hashes\}::text\[\]\)/, 'one insert per batch chunk (review)');
  assert.match(email, /opts\.scope \? `\$\{opts\.scope\}:\$\{to\}` : to/);
  assert.match(email, /if \(IS_PROD\) throw new Error\('LINK_SIGNING_SECRET is not set/, 'no public log key in production');
  assert.match(read('src/app/api/motiv/checkout/route.ts'), /expires_at: Math\.floor\(Date\.now\(\) \/ 1000\) \+ 31 \* 60/, 'lifetime checkout closes after 31 minutes');
  const mig = read('netlify/database/migrations/045_email_log.sql');
  assert.match(mig, /create table if not exists email_log/);
  assert.doesNotMatch(mig, /alter table|drop /i, 'new table only, so a rollback works');
  const purge = read('netlify/functions/purge-deleted.mts');
  assert.match(purge, /delete from newsletter_subscribers where confirmed_at is null/);
  assert.match(purge, /delete from waitlist where confirmed_at is null/);
  assert.match(purge, /delete from email_log where created_at < now\(\) - make_interval\(months => \$\{LOG_RETENTION_MONTHS\}\)/);
  assert.match(purge, /delete from rate_limits where window_start < now\(\) - interval '2 days'/, 'used bot-check answers are cleared');
  assert.match(read('src/app/admin/email/page.tsx'), /from email_log/);
  assert.match(read('src/components/AccountMenu.tsx'), /href: '\/admin\/email'/);
}

// ---------- Privacy request form (#150) ----------
{
  const action = read('src/app/privacy/request/actions.ts');
  assert.match(action, /if \(!\(await passesBotCheck\(form\)\)\) redirect\('\/privacy\/request\?sent=1'\);/, 'a failed check looks like success');
  assert.ok(action.indexOf('passesBotCheck(form)') < action.indexOf('fileRequest('), 'checked before anything is stored or sent');
  const page = read('src/app/privacy/request/page.tsx');
  assert.doesNotMatch(page, /name="website"/, 'BotCheck adds the honeypot, so no second one');
  const priv = read('src/lib/server/privacy.ts');
  assert.match(priv, /\{ kind: 'privacy-confirm', oncePerDays: CONFIRM_RESEND_DAYS, scope: r\.kind \}/, 'low priority, once a week per kind');
  assert.match(priv, /accountId \? \{ kind: 'account' \}/, 'signed-in requests to your own address always go');
  assert.match(priv, /if \(sent !== 'send'\) await db\(\)`delete from privacy_requests where id = \$\{row\.id\} and status = 'unconfirmed'`/, 'no request left without an email');
  assert.match(priv, /return 'sent';\n\}/, 'same answer whether or not the address was mailed');
}

// ---------- Quieter sign-in ----------
{
  const opts = read('src/components/account/SignInOptions.tsx');
  assert.doesNotMatch(opts, /Other ways to sign in|<details/, 'no visible email link when a provider is set up (#154)');
  assert.match(opts, /providers\.length === 0 \|\| emailOpen \? \([\s\S]*\) : null\}/, 'email form only without providers or when asked for');
  const page = read('src/app/signin/page.tsx');
  assert.match(page, /sp\.method === 'email'/);
  assert.doesNotMatch(page, /use an email link/i, 'errors no longer point to the email link');
  assert.match(read('src/components/AccountMenu.tsx'), /> Sign in/, 'Sign in back in the header (#154)');
  // Invite and purchase links use social sign-in too (#154); method=email is only typed by hand
  for (const f of ['src/lib/server/partners.ts', 'src/app/workbench/actions.ts', 'src/lib/server/invites.ts', 'src/app/motiv/thanks/page.tsx', 'src/app/oauth/authorize/page.tsx', 'src/app/reserve/beta/page.tsx']) {
    assert.doesNotMatch(read(f), /method=email/, `${f} doesn't open the email form`);
  }
}

console.log('subscription-bombing: ok');
