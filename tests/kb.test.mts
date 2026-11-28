// Knowledge base API and Ask Emruz (#98): versions, bundles, signatures, changes, Ask Emruz input,
// the support:ask OAuth scope, and the wiring of the API routes.
// Run: node --conditions=react-server --experimental-strip-types tests/kb.test.mts
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx);
    } catch (e) {
      if (spec.startsWith('.') && !/\.[cm]?[jt]sx?$|\.json$/.test(spec)) return next(`${spec}.ts`, ctx);
      throw e;
    }
  },
});

const kb = await import('../src/modules/chat/kb-core.ts');
const oauth = await import('../src/lib/server/kits/oauth-core.ts');
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const flat = (s: string) => s.replace(/\s+/g, ' ');

// ---------- Versions ----------
{
  const { compareVersions, isVersion, nextVersion } = kb;
  assert.ok(isVersion('v2026.11.1') && isVersion('v2026.1.12') && !isVersion('2026.11.1') && !isVersion('v2026.11') && !isVersion('draft'));
  assert.ok(compareVersions('v2026.11.10', 'v2026.11.9') > 0);
  assert.ok(compareVersions('v2027.1.1', 'v2026.12.5') > 0);
  const nov = new Date('2026-11-28T03:00:00Z');
  assert.equal(nextVersion([], nov), 'v2026.11.1');
  assert.equal(nextVersion(['v2026.11.1', 'v2026.11.2', 'v2026.10.7', 'junk'], nov), 'v2026.11.3');
  assert.equal(nextVersion(['v2026.11.4'], new Date('2026-12-01T00:00:00Z')), 'v2026.12.1', 'numbering restarts each month (UTC)');
}

// ---------- Reading emruz-kb ----------
const fixture = fileURLToPath(new URL('./fixtures/kb', import.meta.url));
const files = new Map<string, Buffer>();
for (const n of readdirSync(`${fixture}/entries`)) files.set(`entries/${n}`, readFileSync(`${fixture}/entries/${n}`));
files.set('synonyms.txt', readFileSync(`${fixture}/synonyms.txt`));
{
  const r = kb.readKbFiles(files);
  assert.deepEqual(r.problems, []);
  assert.equal(r.entries.length, 4);
  assert.deepEqual(r.synonyms.map((s) => s.term), ['price', 'kits']);
  const extra = new Map(files);
  extra.set('README.md', Buffer.from('# not an entry'));
  extra.set('entries/README.md', Buffer.from('# not an entry'));
  extra.set('entries/_draft.md', Buffer.from('skipped'));
  extra.set('entries/motiv/motiv-price.md', files.get('entries/motiv-price.md')!);
  extra.set('entries/bad.md', Buffer.from('---\nkey: bad\nquestion: Q\nsource: https://evil.example\n---\nA'));
  extra.set('entries/big.md', Buffer.alloc(70 * 1024, 'a'));
  extra.set('synonyms.txt', Buffer.from('no colon here'));
  const x = kb.readKbFiles(extra);
  assert.equal(x.entries.length, 4, 'bad, oversized and duplicate files are left out');
  assert.ok(x.problems.some((p) => /entries\/bad\.md: source must be a page on this site/.test(p)));
  assert.ok(x.problems.some((p) => /big\.md: larger than 64 KB/.test(p)));
  assert.ok(x.problems.some((p) => /motiv-price is used by another file/.test(p)));
  assert.ok(x.problems.some((p) => /^synonyms\.txt:/.test(p)));
}

// ---------- Bundles and signatures ----------
const { entries, synonyms } = kb.readKbFiles(files);
const staff = entries.find((e) => e.audience.includes('staff'))!;
assert.ok(staff, 'the fixture has a staff entry');
const pub = kb.publicEntries(entries);
assert.ok(!pub.some((e) => e.key === staff.key), 'staff, partner and admin entries never reach the apps');
const payload = kb.buildPayload({ version: 'v2026.11.1', commit: 'a'.repeat(40), published_at: '2026-11-28T00:00:00.000Z', entries: pub, synonyms });
assert.equal(payload, kb.buildPayload({ version: 'v2026.11.1', commit: 'a'.repeat(40), published_at: '2026-11-28T00:00:00.000Z', entries: [...pub].reverse(), synonyms: [...synonyms].reverse() }), 'stable JSON');
const parsed = JSON.parse(payload);
assert.equal(parsed.format, kb.BUNDLE_FORMAT);
assert.deepEqual(Object.keys(parsed.entries[0]), ['key', 'question', 'answer', 'audience', 'source', 'tags', 'actions', 'products', 'featured', 'sort']);
{
  const { privateKey } = crypto.generateKeyPairSync('ed25519');
  const der = privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64');
  const k = kb.signingKeyFrom(der, 'test-1')!;
  const pinned = { 'test-1': kb.publicKeyOf(k.key) };
  const env = kb.sign(payload, k.key, k.kid);
  assert.equal(env.format, kb.ENVELOPE_FORMAT);
  assert.deepEqual(kb.verifyEnvelope(env, pinned), parsed, 'a good bundle verifies and parses');
  assert.equal(kb.verifyEnvelope({ ...env, kid: 'other' }, pinned), null, 'unknown key ID');
  assert.equal(kb.verifyEnvelope({ ...env, format: 'x' }, pinned), null);
  const tampered = Buffer.from(payload.replace('"featured":true', '"featured":false'));
  assert.equal(kb.verifyEnvelope({ ...env, payload: tampered.toString('base64url') }, pinned), null, 'a changed payload fails');
  assert.equal(kb.verifyEnvelope(env), null, 'the test key is not pinned');
  assert.equal(kb.signingKeyFrom('', 'x'), null);
  assert.equal(kb.signingKeyFrom(der, undefined), null);
  const rsa = crypto.generateKeyPairSync('rsa', { modulusLength: 1024 }).privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64');
  assert.throws(() => kb.signingKeyFrom(rsa, 'x'), /Ed25519/);
}
assert.deepEqual(kb.KB_PUBLIC_KEYS, { 'kb-202611': 'pSjqG5Cdpx7FjBm1KZmfxab4tygYIU_bj5x48_0TSUM' }, 'the pinned key');
assert.equal(Buffer.from(kb.KB_PUBLIC_KEYS['kb-202611'], 'base64url').length, 32);

// ---------- Changes ----------
{
  const a = JSON.parse(payload);
  const b = JSON.parse(payload);
  b.version = 'v2026.11.2';
  b.entries[0] = { ...b.entries[0], answer: 'Changed.' };
  const removedKey = b.entries.pop().key;
  b.entries.push({ ...b.entries[0], key: 'brand-new' });
  const d = kb.diffBundles(a, b);
  assert.equal(d.format, kb.CHANGES_FORMAT);
  assert.deepEqual(d.changed.map((e) => e.key).sort(), [b.entries[0].key, 'brand-new'].sort());
  assert.deepEqual(d.removed, [removedKey]);
  assert.equal(d.synonyms, null, 'synonyms unchanged');
  b.synonyms = [{ term: 'new', synonyms: ['fresh'] }];
  assert.deepEqual(kb.diffBundles(a, b).synonyms, b.synonyms);
  assert.deepEqual(kb.draftDiff(entries, entries), { added: [], changed: [], removed: [] });
}

// ---------- Ask Emruz input ----------
{
  const ok = kb.parseAsk({ app: 'motiv', app_version: '1.4.2', kb_version: 'v2026.11.1', question: ' Why won’t it record?\r\n ', details: { os: 'macOS 15' }, approved: true });
  assert.ok(ok.ok);
  if (ok.ok) assert.deepEqual(ok.ask, { app: 'motiv', appVersion: '1.4.2', kbVersion: 'v2026.11.1', question: 'Why won’t it record?', details: { os: 'macOS 15' } });
  const bad = (b: Record<string, unknown>, re: RegExp) => {
    const r = kb.parseAsk(b);
    assert.ok(!r.ok && re.test(r.error), `${JSON.stringify(b).slice(0, 80)} -> ${r.ok ? 'ok' : r.error}`);
  };
  const base = { app: 'motiv', question: 'Q', approved: true };
  bad({ ...base, approved: false }, /approve/);
  bad({ app: 'motiv', question: 'Q' }, /approve/);
  bad({ ...base, app: 'other' }, /app must be/);
  bad({ ...base, question: '' }, /question is required/);
  bad({ ...base, question: 'x'.repeat(2001) }, /question is required/);
  bad({ ...base, logs: 'secret stuff' }, /Unknown field "logs"/);
  bad({ ...base, details: { 'Bad Key': 'x' } }, /not a valid name/);
  bad({ ...base, details: { a: 1 } }, /must be text/);
  bad({ ...base, details: { a: 'x'.repeat(501) } }, /must be text/);
  bad({ ...base, details: Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`k${i}`, 'v'])) }, /up to 10/);
  bad({ ...base, details: ['a'] }, /object/);
  bad({ ...base, kb_version: 'latest' }, /kb_version/);
  bad({ ...base, app_version: '1.0; rm -rf' }, /app_version/);
  assert.equal(kb.ASK_RETENTION_MONTHS, 13);
}

// ---------- OAuth scope for Ask Emruz ----------
{
  const { SCOPE, SCOPES, SUPPORT_SCOPE, hasScope, parseScopes, authServerMetadata, protectedResourceMetadata } = oauth;
  assert.equal(SCOPE, 'kits:read');
  assert.equal(SUPPORT_SCOPE, 'support:ask');
  assert.equal(parseScopes(undefined), 'kits:read', 'no scope asked: the kits, as before');
  assert.equal(parseScopes(''), 'kits:read');
  assert.equal(parseScopes('support:ask'), 'support:ask');
  assert.equal(parseScopes('support:ask kits:read support:ask'), 'kits:read support:ask');
  assert.equal(parseScopes('support:ask admin'), null);
  assert.ok(hasScope('kits:read support:ask', 'support:ask') && !hasScope('kits:read', 'support:ask') && !hasScope('support:asker', 'support:ask'));
  const cfg = { issuer: 'https://emruz.com', resource: 'https://emruz.com/api/mcp' };
  assert.deepEqual(authServerMetadata(cfg).scopes_supported, [...SCOPES]);
  assert.deepEqual(protectedResourceMetadata(cfg).scopes_supported, [...SCOPES]);

  const mcp = flat(read('src/app/api/mcp/route.ts'));
  assert.match(mcp, /if \(!claims \|\| !hasScope\(claims\.scope, SCOPE\)\)/, 'an Ask Emruz token cannot read the kits');
  const consent = flat(read('src/app/oauth/authorize/Consent.tsx'));
  assert.match(consent, /only after you see and approve exactly what is sent/);
  assert.match(read('src/app/oauth/authorize/page.tsx'), /scopes=\{check\.req\.scope\.split\(' '\)\}/);
}

// ---------- API routes ----------
{
  const bundle = flat(read('src/modules/chat/handlers/kb.ts'));
  assert.match(bundle, /kbLimited\(req, 'bundle', 30\)/);
  assert.match(bundle, /if \(!version \|\| !isVersion\(version\)\) return kbError\(404/, 'drafts are never served');
  assert.match(bundle, /'public, max-age=86400, immutable'/);
  assert.match(bundle, /if-none-match/);
  const store = flat(read('src/modules/chat/kb-store.ts'));
  assert.match(store, /where version = \$\{version\} and signature is not null/, 'only signed versions are served');
  assert.match(store, /entries: publicEntries\(entries\)/, 'the signed bundle has public entries only');
  assert.match(store, /pinned !== publicKeyOf\(k\.key\)/, 'the signing key must match the pinned public key');
  assert.match(store, /if \(!isDraft && !key\) throw/, 'a release is never stored unsigned');

  const changes = flat(read('src/modules/chat/handlers/kb.ts'));
  assert.match(changes, /if \(!isVersion\(since\) \|\| !to \|\| !isVersion\(to\)\)/);
  const search = flat(read('src/modules/chat/handlers/kb.ts'));
  assert.match(search, /audiences: \['public'\], signedIn: false/, 'the public search sees public entries only');
  assert.match(search, /kbLimited\(req, 'search', 30\)/);

  const ask = flat(read('src/modules/chat/handlers/kb.ts'));
  assert.match(ask, /if \(r === 'insufficient_scope'\) \{ return kbError\(403, 'insufficient_scope'/);
  assert.match(ask, /verifyAppToken\(bearer, SUPPORT_SCOPE\)/);
  const host = flat(read('src/lib/server/chat-host.ts'));
  assert.match(host, /if \(!hasScope\(claims\.scope, scope\)\) return 'insufficient_scope';/);
  assert.match(host, /if \(!\(await grantActive\(oauthStore, claims\)\)\) return 'invalid';/, 'a disconnected app cannot ask');
  assert.match(host, /accountId: a\.impersonatedBy \? null : a\.id/, 'not while viewing as someone');
  assert.match(ask, /if \(!sameOrigin\(req\)\) return unauthorized\(\); const v = await chatHost\(\)\.visitor\(\); if \(!v\.accountId\) return unauthorized\(\);/, 'website sessions: same origin only');
  assert.match(ask, /rateLimitCheck\(`kb:ask:ip:\$\{clientIp\(req\)\}`, 20, 3600\)/);
  assert.match(ask, /\[`kb:ask:acct:\$\{caller\.accountId\}`, 5, 3600\], \[`kb:ask:acct-day:\$\{caller\.accountId\}`, 20, 86_400\]/);
  assert.match(ask, /> MAX_BODY\) return kbError\(413/);
  assert.match(ask, /const r = parseAsk\(body\)/);
  assert.match(host, /deleted_at is null/);

  const api = flat(read('src/modules/chat/kb-api.ts'));
  assert.match(api, /'access-control-allow-origin': '\*'/);
  assert.doesNotMatch(api, /allow-credentials/, 'no cookies cross-origin');
  for (const r of ['versions', 'bundle/[version]', 'changes', 'keys', 'search', 'ask']) {
    assert.match(read(`src/app/api/kb/v1/${r}/route.ts`), /kbOptions as OPTIONS \} from '@\/modules\/chat'/, `${r} answers preflight`);
  }
}

// ---------- GitHub, settings, data ----------
{
  const gh = flat(read('src/modules/chat/kb-github.ts'));
  assert.match(gh, /process\.env\.KB_TOKEN/);
  assert.match(gh, /AbortSignal\.timeout\(TIMEOUT_MS\)/);
  assert.match(gh, /if \(!\/\^\[0-9a-f\]\{40\}\$\/\.test\(commit\)\)/, 'archives by full commit only');
  assert.match(gh, /MAX_TARBALL/);
  assert.doesNotMatch(gh, /force: true/, 'drafts are never force-moved');

  const sql = read('netlify/database/migrations/035_kb.sql');
  assert.doesNotMatch(sql, /\bdrop\s+(table|column)\b|\balter\s+table\b[^;]*\b(drop|rename|type)\b/i, 'additive only');
  assert.match(sql, /check \(\(version = 'draft'\) = \(signature is null\)\)/, 'releases signed, drafts not');
  assert.match(sql, /alter table chat_logs add column if not exists kb_version text/);
  assert.match(sql, /references accounts\(id\) on delete cascade/);

  const settings = flat(read('src/app/admin/settings/actions.ts'));
  assert.match(settings, /if \(def\.key === 'kb_hold'\)/, 'a hold must be a release this site has read');
  const purge = flat(read('netlify/functions/purge-deleted.mts'));
  assert.match(purge, /delete from ask_emruz where created_at < now\(\) - make_interval\(months => \$\{LOG_RETENTION_MONTHS\}\)/);
  const data = flat(read('src/lib/privacy/data.ts'));
  assert.match(data, /from ask_emruz where account_id = \$\{s\.accountId\}/);
  assert.match(data, /delete from ask_emruz where account_id = \$\{s\.accountId\}/);
  const policy = flat(read('src/app/privacy/page.tsx'));
  assert.ok(policy.includes('Ask Emruz questions: 13 months.'));
  assert.ok(policy.includes('shows you exactly what will be sent'));

  const docs = read('docs/kb-api.md');
  for (const s of ['pSjqG5Cdpx7FjBm1KZmfxab4tygYIU_bj5x48_0TSUM', 'kb-202611', 'KB_TOKEN', 'KB_SIGNING_KEY', '/api/kb/v1/bundle/', 'support:ask', 'emruz-kb-signed/1']) {
    assert.ok(docs.includes(s), `docs/kb-api.md mentions ${s}`);
  }
  assert.ok(!read('src/modules/chat/answers.ts').includes('from faqs'), 'the chat reads the knowledge base, not its old copy');
}

console.log('kb tests passed');
