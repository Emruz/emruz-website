// Chat operator (#105): Emruz admins see every organization, suspend and resume one, and set up a
// customer by hand. Access, suspend and resume (chat refused, members read-only, digest skipped),
// the emruz guard and the audit record.
// Run: node --conditions=react-server --experimental-strip-types tests/chat-operator.test.mts
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// The module's host is a fake that records queries, emails and audit records
const FAKE_HOST = 'data:text/javascript,export default new Proxy({}, { get: (_, k) => globalThis.__chatHost[k] });';
registerHooks({
  resolve(spec, ctx, next) {
    if (spec === '@chat-host') return { url: FAKE_HOST, shortCircuit: true };
    try {
      return next(spec, ctx);
    } catch (e) {
      if (spec.startsWith('.') && !/\.[cm]?[jt]sx?$|\.json$/.test(spec)) return next(`${spec}.ts`, ctx);
      throw e;
    }
  },
});

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');
const flat = (s: string) => s.replace(/\s+/g, ' ');
const walk = (dir: string): string[] =>
  readdirSync(path.join(root, dir)).flatMap((n) => {
    const p = `${dir}/${n}`;
    return statSync(path.join(root, p)).isDirectory() ? walk(p) : [p];
  });

// ---------- A fake database ----------
type Q = { text: string; values: unknown[] };
type Rule = [RegExp, (q: Q) => unknown[] & { count?: number }];
const queries: Q[] = [];
const emails: { to: string; subject: string; text: string }[] = [];
const events: { kind: string; detail: Record<string, unknown>; ids: { accountId?: string | null; actor?: string | null } }[] = [];
let rules: Rule[] = [];
const rows = (r: unknown[], count = r.length) => Object.assign(r, { count });
function sql(strings: TemplateStringsArray, ...values: unknown[]) {
  const q = { text: flat(strings.join('$')), values };
  queries.push(q);
  const rule = rules.find(([re]) => re.test(q.text));
  return Promise.resolve(rule ? rule[1](q) : rows([]));
}
sql.begin = (fn: (tx: typeof sql) => unknown) => fn(sql);
sql.json = (v: unknown) => v;
sql.unsafe = (s: string) => s;
(globalThis as Record<string, unknown>).__chatHost = {
  siteKey: 'emruz',
  siteUrl: 'https://emruz.example',
  isProd: false,
  db: () => sql,
  audit: async (kind: string, detail: Record<string, unknown>, ids = {}) => void events.push({ kind, detail, ids }),
  sendEmail: async (to: string, subject: string, text: string) => void emails.push({ to, subject, text }),
};
const reset = (r: Rule[]) => {
  queries.length = 0;
  emails.length = 0;
  events.length = 0;
  rules = r;
};

const core = await import('../src/modules/chat/operator-core.ts');
const op = await import('../src/modules/chat/operator.ts');
const orgAdmin = await import('../src/modules/chat/org-admin.ts');
const orgSettings = await import('../src/modules/chat/org-settings.ts');
const admin = { id: '00000000-0000-0000-0000-000000000001', email: 'ops@emruz.example' };

// ---------- Input checks and the emruz guard ----------
{
  assert.deepEqual(core.checkNewOrg({ key: ' Acme ', name: ' Acme Co ', owner: ' Owner@Acme.Example ' }), { ok: true, value: { key: 'acme', name: 'Acme Co', owner: 'owner@acme.example' } });
  assert.equal(core.checkNewOrg({ key: '-bad', name: 'x', owner: 'a@b.co' }).ok, false);
  assert.equal(core.checkNewOrg({ key: 'acme', name: '', owner: 'a@b.co' }).ok, false);
  assert.equal(core.checkNewOrg({ key: 'acme', name: 'x'.repeat(81), owner: 'a@b.co' }).ok, false);
  assert.equal(core.checkNewOrg({ key: 'acme', name: 'Acme', owner: 'not an email' }).ok, false);
  assert.equal(core.checkNewOrg({ key: 'acme', name: 'Acme\r\nBcc: x@y.z', owner: 'a@b.co' }).ok, false, 'one line, since it goes in email');
  assert.equal(core.canSuspend({ kind: 'host' }), false);
  assert.equal(core.canSuspend({ kind: 'customer' }), true);
  console.log('input checks passed');
}

// ---------- Suspend and resume ----------
{
  // Emruz's own organization can't be suspended, and nothing is changed or recorded
  reset([[/select kind, active from chat_orgs/, () => rows([{ kind: 'host', active: true }])]]);
  assert.deepEqual(await op.setOrgActive(admin, 'emruz', false), { ok: false, error: "Emruz's own organization can't be suspended." });
  assert.equal(queries.filter((q) => /^update/.test(q.text.trim())).length, 0);
  assert.equal(events.length, 0);

  reset([[/select kind, active from chat_orgs/, () => rows([])]]);
  assert.equal((await op.setOrgActive(admin, 'nope', false)).ok, false);

  // Suspend: one guarded update, and an audit record with who did it
  reset([
    [/select kind, active from chat_orgs/, () => rows([{ kind: 'customer', active: true }])],
    [/update chat_orgs/, () => rows([], 1)],
  ]);
  assert.deepEqual(await op.setOrgActive(admin, 'acme', false), { ok: true });
  const upd = queries.find((q) => q.text.includes('update chat_orgs'))!;
  assert.match(upd.text, /set active = \$ where key = \$ and kind = 'customer' and active = \$/, 'never the host');
  assert.deepEqual(upd.values, [false, 'acme', true]);
  assert.deepEqual(events, [{ kind: 'chat_org_suspended', detail: { org: 'acme' }, ids: { accountId: admin.id, actor: 'admin:ops@emruz.example' } }]);

  // Resume
  reset([
    [/select kind, active from chat_orgs/, () => rows([{ kind: 'customer', active: false }])],
    [/update chat_orgs/, () => rows([], 1)],
  ]);
  assert.deepEqual(await op.setOrgActive(admin, 'acme', true), { ok: true });
  assert.equal(events[0].kind, 'chat_org_resumed');

  // Already in that state: nothing changes and nothing is recorded
  reset([[/select kind, active from chat_orgs/, () => rows([{ kind: 'customer', active: false }])]]);
  assert.deepEqual(await op.setOrgActive(admin, 'acme', false), { ok: true });
  assert.equal(events.length, 0);

  // This server's caches are cleared at once; others expire within 30 seconds
  const src = flat(read('src/modules/chat/operator.ts'));
  assert.match(src, /clearSiteCache\(\); clearBotCache\(\); clearLiveCache\(\);/);
  assert.match(flat(read('src/modules/chat/sites.ts')), /const TTL_MS = 30_000;/);
  assert.match(flat(read('src/modules/chat/bots.ts')), /const TTL_MS = 30_000;/);
  console.log('suspend and resume checks passed');
}

// ---------- A suspended organization's chat, digest and admin ----------
{
  // The chat API and the embed only know sites of active organizations
  assert.match(flat(read('src/modules/chat/sites.ts')), /from chat_sites s join chat_orgs o on o\.key = s\.org and o\.active where s\.key = \$\{key\} and s\.active/);
  assert.match(read('src/app/chat/embed/page.tsx'), /await getSite\(key\)/, 'the embed shows nothing for an unknown site');
  assert.match(read('src/modules/chat/handlers/chat.ts'), /requestContext\(/, 'the chat API refuses unknown sites');
  // The digest skips it
  assert.match(flat(read('netlify/functions/chat-digest.mts')), /from chat_orgs where kind = 'customer' and active/);
  // Invitations to it can't be accepted while it is suspended
  assert.match(flat(read('src/modules/chat/org-admin.ts')), /join chat_orgs o on o\.key = i\.org and o\.active/);

  // Members still get in, read-only: every change refuses
  reset([[/from chat_members m join chat_orgs o/, () => rows([{ name: 'Acme', role: 'owner', active: false }])]]);
  const ctx = await orgAdmin.orgContext({ id: admin.id, email: 'owner@acme.example' }, 'acme');
  assert.ok(ctx);
  assert.equal(ctx.suspended, true);
  assert.throws(() => orgAdmin.writable(ctx), { message: core.SUSPENDED_NOTICE });
  const kb = { id: 'k', key: 'main', name: 'Main', live: 'v1', hold: null, entries: 1, draftChanges: 1 };
  queries.length = 0;
  await assert.rejects(orgAdmin.saveOrgSynonyms(ctx, kb, 'a, b'), { message: core.SUSPENDED_NOTICE });
  await assert.rejects(orgAdmin.publishOrgKb(ctx, kb), { message: core.SUSPENDED_NOTICE });
  await assert.rejects(orgAdmin.inviteMember(ctx, 'x@acme.example', 'editor'), { message: core.SUSPENDED_NOTICE });
  await assert.rejects(orgSettings.createKb(ctx, { key: 'more', name: 'More' }), { message: core.SUSPENDED_NOTICE });
  assert.equal(queries.length, 0, 'nothing reaches the database');
  // Reading still works
  reset([[/from chat_kb_versions/, () => rows([{ synonyms: [] }])]]);
  assert.equal(await orgAdmin.orgSynonyms(ctx, kb), '');

  // Every change in org-admin.ts and org-settings.ts checks first
  const reads = new Set(['memberOrgs', 'orgContext', 'orgKbs', 'orgKb', 'orgEntries', 'orgEntry', 'orgSynonyms', 'orgVersions', 'tryOrgKb', 'orgReview', 'orgLeads', 'exportOrgLeads', 'orgMembers', 'orgInvites', 'inviteByToken', 'acceptInvite', 'writable', 'orgSites', 'orgSite', 'orgBots', 'orgKbChoices', 'siteRoutes', 'whichBot']);
  for (const f of ['src/modules/chat/org-admin.ts', 'src/modules/chat/org-settings.ts']) {
    for (const fn of read(f).split(/\nexport (?:async )?function /).slice(1)) {
      const name = fn.slice(0, fn.indexOf('('));
      if (reads.has(name)) continue;
      assert.match(fn, /\{\n {2}writable\(ctx\);\n/, `${name} refuses in a suspended organization`);
    }
  }

  // Chat admin: changes go back with the notice, forms are disabled, and every page says why
  const member = flat(read('src/app/chat-admin/member.ts'));
  assert.match(member, /if \(opts\.write && ctx\.suspended\) redirect\(`\$\{back\}\?err=1&msg=\$\{encodeURIComponent\(SUSPENDED_NOTICE\)\}`\);/);
  assert.match(member, /locked: stepUp \|\| ctx\.suspended, reauth: stepUp && !ctx\.suspended/);
  const layout = flat(read('src/app/chat-admin/[org]/layout.tsx'));
  assert.match(layout, /await member\(org, orgPath\(org\)\)/);
  assert.match(layout, /\{ctx\.suspended && \(/);
  assert.match(layout, /\{SUSPENDED_NOTICE\}/);
  for (const f of walk('src/app/chat-admin').filter((x) => x.endsWith('.tsx'))) {
    assert.doesNotMatch(read(f), /locked && <ReauthBanner/, `${f}: sign in again only when that would help`);
    for (const bar of read(f).match(/<SaveBar [^>]*\/>/g) ?? []) assert.match(bar, /disabled=\{/, `${f}: its Save button is off while read-only`);
  }
  assert.match(read('src/components/SaveBar.tsx'), /<button form=\{form\} disabled=\{disabled\}/);
  assert.match(flat(read('src/app/chat-admin/[org]/settings/page.tsx')), /const canAdd = owner && !ctx\.suspended;/, 'no Add links while suspended');
  console.log('suspended organization checks passed');
}

// ---------- Create an organization and invite its first owner ----------
{
  reset([]);
  const bad = await op.createOrg(admin, { key: 'Bad Key!', name: 'Acme', owner: 'o@acme.example' });
  assert.equal(bad.ok, false);
  assert.equal(queries.length, 0);

  reset([[/insert into chat_orgs/, () => rows([])]]);
  assert.deepEqual(await op.createOrg(admin, { key: 'acme', name: 'Acme', owner: 'o@acme.example' }), { ok: false, error: 'That key is taken. Choose another.' });
  assert.equal(emails.length, 0);
  assert.equal(events.length, 0);

  reset([[/insert into chat_orgs/, () => rows([{ key: 'acme' }])]]);
  assert.deepEqual(await op.createOrg(admin, { key: 'acme', name: 'Acme', owner: 'O@Acme.Example' }), { ok: true, key: 'acme' });
  const org = queries.find((q) => q.text.includes('insert into chat_orgs'))!;
  assert.match(org.text, /values \(\$, \$, 'customer'\) on conflict \(key\) do nothing/, 'always a customer, never replacing one');
  const inv = queries.find((q) => q.text.includes('insert into chat_invites'))!;
  assert.match(inv.text, /\(org, email, role, token_hash, invited_by, expires_at\) values \(\$, \$, 'owner', \$, \$, now\(\) \+ make_interval\(days => \$\)\)/);
  assert.equal(inv.values[0], 'acme');
  assert.equal(inv.values[1], 'o@acme.example');
  assert.match(String(inv.values[2]), /^[0-9a-f]{64}$/, 'only the hash is kept');
  assert.equal(inv.values[3], 'admin:ops@emruz.example');
  assert.equal(emails.length, 1);
  assert.equal(emails[0].to, 'o@acme.example');
  const link = emails[0].text.match(/https:\/\/emruz\.example\/chat-admin\/invite\/([A-Za-z0-9_-]+)/);
  assert.ok(link, 'the email has the invitation link');
  assert.notEqual(link[1], inv.values[2]);
  assert.deepEqual(events, [{ kind: 'chat_org_created', detail: { org: 'acme', name: 'Acme', owner: 'o@acme.example' }, ids: { accountId: admin.id, actor: 'admin:ops@emruz.example' } }]);
  console.log('create organization checks passed');
}

// ---------- Only Emruz admins open the operator pages; changes need a recent sign-in ----------
{
  for (const f of ['src/app/admin/chat/page.tsx', 'src/app/admin/chat/[org]/page.tsx']) {
    const src = flat(read(f));
    assert.match(src, /if \(!isAdmin\(account\) \|\| account\.impersonatedBy/, `${f} is for admins`);
    assert.match(src, /const locked = needsStepUp\(account\);/, `${f} is read-only until a recent sign-in`);
  }
  const actions = read('src/app/admin/chat/actions.ts');
  assert.match(flat(actions), /if \(!a \|\| !isAdmin\(a\) \|\| a\.impersonatedBy\) notFound\(\); requireRecentSignIn\(a, back\);/);
  for (const fn of actions.split(/\nexport async function /).slice(1)) {
    assert.match(fn, /await operator\(back\)/, `${fn.slice(0, fn.indexOf('('))} checks the admin`);
  }
  // The organization page shows the audit record
  const page = flat(read('src/app/admin/chat/[org]/page.tsx'));
  assert.match(page, /from events where detail->>'org' = \$\{key\}/);
  assert.match(page, /OPERATOR_EVENTS/);
  assert.deepEqual([...core.OPERATOR_EVENTS], ['chat_org_created', 'chat_org_suspended', 'chat_org_resumed']);
  // In the Admin menu
  assert.match(read('src/components/AccountMenu.tsx'), /href: '\/admin\/chat'/);
  console.log('access checks passed');
}

console.log('chat operator tests passed');
