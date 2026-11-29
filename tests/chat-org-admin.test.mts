// Chat customer admin (#102): every query scoped to the member's organization, owners-only people
// changes, recent sign-in for changes, invitations, review, leads export, digest and migration 039.
// Run: node --conditions=react-server --experimental-strip-types tests/chat-org-admin.test.mts
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');
const flat = (s: string) => s.replace(/\s+/g, ' ');
const walk = (dir: string): string[] =>
  readdirSync(path.join(root, dir)).flatMap((n) => {
    const p = `${dir}/${n}`;
    return statSync(path.join(root, p)).isDirectory() ? walk(p) : [p];
  });

// ---------- Every customer admin query is scoped to the organization ----------
{
  const src = read('src/modules/chat/org-admin.ts');
  // Split into exported functions and check each one's SQL
  const fns = src.split(/\nexport (?:async )?function /).slice(1);
  const unscoped = new Set(['memberOrgs', 'orgContext', 'inviteByToken', 'acceptInvite']);
  for (const fn of fns) {
    const name = fn.slice(0, fn.indexOf('('));
    const sig = flat(fn.slice(0, fn.indexOf('{')));
    if (!unscoped.has(name)) assert.match(sig, /^\w+\(ctx: OrgCtx/, `${name} takes the member's context first`);
    for (const q of fn.match(/`[^`]*\b(from|into|update)\s+chat_[a-z_]+[^`]*`/g) ?? []) {
      const sql = flat(q);
      if (/chat_kb_(entries|versions)/.test(sql)) assert.match(sql, /kb = \$\{(kb|k)(\.id)?\}|l\.org = \$\{ctx\.org\}/, `${name}: one knowledge base: ${sql.slice(0, 80)}`);
      else if (/chat_(logs|leads|members|invites|kbs|org_review_done)\b/.test(sql) && !unscoped.has(name)) {
        assert.match(sql, /org = \$\{ctx\.org\}|\$\{ctx\.org\},/, `${name}: one organization: ${sql.slice(0, 80)}`);
      }
    }
  }
  // Knowledge bases come only from the member's organization, and only customers' kind
  assert.match(flat(src), /from chat_kbs where org = \$\{ctx\.org\} and source = 'db'/);
  // A suspended organization's members still get a context, read-only (#105)
  assert.match(flat(src), /where m\.org = \$\{org\} and m\.account_id = \$\{account\.id\} and o\.kind = 'customer'`/, 'membership of a customer organization');
  assert.match(flat(src), /suspended: !m\.active \} as OrgCtx/, 'the context says whether it is suspended');
  // The context can't be made by hand elsewhere
  assert.match(src, /declare const orgCtxBrand: unique symbol;/);
  for (const f of walk('src').filter((x) => /\.(ts|tsx)$/.test(x) && x !== 'src/modules/chat/org-admin.ts')) {
    assert.doesNotMatch(read(f), /as OrgCtx\b/, `${f} doesn't forge a member context`);
  }
  // People: owners only, and never the last owner
  for (const fn of ['inviteMember', 'revokeInvite', 'setMemberRole', 'removeMember']) {
    assert.match(flat(src.slice(src.indexOf(`function ${fn}(`))).slice(0, 300), /ownerOnly\(ctx\);/, `${fn} is for owners`);
  }
  assert.equal((src.match(/An organization needs at least one owner\./g) ?? []).length, 2);
  // Invitations: only the hash is kept, single use, expiring, verified address only
  assert.match(flat(src), /token_hash, invited_by, expires_at\) values \(\$\{ctx\.org\}, \$\{email\}, \$\{role\}, \$\{sha256\(token\)\}/);
  assert.match(flat(src), /update chat_invites set accepted_at = now\(\) where id = \$\{i\.id\} and accepted_at is null and revoked_at is null and expires_at > now\(\)/);
  assert.match(flat(read('src/app/chat-admin/actions.ts')), /acceptInvite\(token, \{ id: a\.id, emails: a\.verifiedEmails \}\)/, 'only verified addresses accept');
  console.log('scoping checks passed');
}

// ---------- Actions and pages check membership ----------
{
  const actions = read('src/app/chat-admin/actions.ts');
  const fns = actions.split(/\nexport async function /).slice(1);
  for (const fn of fns) {
    const name = fn.slice(0, fn.indexOf('('));
    const body = flat(fn);
    if (name === 'acceptInviteAction') {
      assert.match(body, /requireRecentSignIn\(a, back\)/);
      continue;
    }
    assert.match(body, /await (member|memberKb)\(/, `${name} checks membership`);
    if (name !== 'tryAction') assert.match(body, /write: true/, `${name} needs a recent sign-in`);
    if (/invite|Invite|member(Role|Remove)|removeMember/.test(name)) assert.match(body, /owner: true/, `${name} is for owners`);
  }
  const member = flat(read('src/app/chat-admin/member.ts'));
  assert.match(member, /if \(account\.impersonatedBy \|\| !\/\^\[a-z0-9\]\[a-z0-9-\]\{0,39\}\$\/\.test\(org\)\) notFound\(\);/);
  assert.match(member, /if \(!ctx\) notFound\(\);/, "another organization's pages are not found");
  for (const f of walk('src/app/chat-admin/[org]').filter((x) => x.endsWith('page.tsx'))) {
    assert.match(read(f), /await (member|memberKb)\(/, `${f} checks membership`);
  }
  const exp = flat(read('src/app/chat-admin/[org]/leads/export/route.ts'));
  assert.match(exp, /if \(!a \|\| !ctx\) return new Response\('Not found', \{ status: 404 \}\);/);
  assert.match(exp, /if \(needsStepUp\(a\)\)/, 'exporting personal data needs a recent sign-in');
  // Forms with several fields keep the Save button at the top
  for (const f of ['src/app/chat-admin/EntryForm.tsx', 'src/app/chat-admin/[org]/kb/[kb]/synonyms/page.tsx', 'src/app/chat-admin/[org]/people/page.tsx']) {
    const s = read(f);
    assert.ok(s.indexOf('<SaveBar') > s.indexOf('<form'), `${f}: SaveBar inside the form`);
  }
  console.log('membership checks passed');
}

// ---------- emruz.com's own admin, digest and leads stay emruz.com's ----------
{
  const admin = flat(read('src/modules/chat/admin.ts'));
  const review = admin.slice(admin.indexOf('export async function reviewData'), admin.indexOf('export async function markReviewed'));
  assert.equal((review.match(/org = \$\{org\}/g) ?? []).length, 6, "emruz.com's review leaves customers' questions out");
  assert.match(flat(read('src/app/admin/leads/page.tsx')), /where l\.org = 'emruz'/);
  const digest = flat(read('netlify/functions/chat-digest.mts'));
  assert.ok((digest.match(/org = 'emruz'/g) ?? []).length >= 4, "emruz.com's digest counts only its own chat");
  assert.match(digest, /where m\.org = \$\{org\.key\} and m\.role = 'owner'/, "customers' digests go to their owners");
  const { orgDigestEmail } = await import('../src/modules/chat/digest.ts');
  const m = orgDigestEmail({ key: 'acme', name: 'Acme' }, { questions: 5, answered: 3, unanswered: 2, ratedUp: 1, ratedDown: 0, leads: 1, lowRated: 0, top: [{ question: 'how many products', count: 2 }] }, 'https://emruz.com');
  assert.equal(m.subject, 'Acme chat: 2 unanswered of 5');
  assert.match(m.text, /https:\/\/emruz\.com\/chat-admin\/acme\/review/);
  assert.doesNotMatch(m.text, /Ask Emruz/);
}

// ---------- Leads CSV ----------
{
  const { leadsCsv } = await import('../src/modules/chat/leads-csv.ts');
  const csv = leadsCsv([
    { created_at: new Date('2026-11-28T10:00:00Z'), kind: 'lead', name: '=HYPERLINK("x")', email: 'a@b.co', company: 'A, Inc', topic: 'sales', note: 'line1\nline2', site: 'demo', question: null },
  ]);
  const [head, row] = csv.trim().split('\r\n');
  assert.equal(head, 'created_at,kind,name,email,company,topic,note,site,question');
  assert.match(row, /^2026-11-28T10:00:00\.000Z,lead,"'=HYPERLINK\(""x""\)",a@b\.co,"A, Inc",sales,"line1\nline2",demo,$/, 'formulas are defused and cells quoted');
}

// ---------- Drafts start from the live version ----------
{
  const kbDb = flat(read('src/modules/chat/kb-db.ts'));
  assert.match(kbDb, /insert into chat_kb_versions \(kb, version\) values \(\$\{kb\}, \$\{DB_DRAFT\}\) on conflict \(kb, version\) do nothing returning kb/);
  assert.match(kbDb, /select kb, \$\{DB_DRAFT\}, key, question, also, answer, source_path, tags, featured, sort, vecs from chat_kb_entries where kb = \$\{kb\} and version = \$\{live\.version\}/, 'a new draft copies the version served now');
}

// ---------- Migration 039 ----------
{
  const m = read('netlify/database/migrations/039_chat_members.sql');
  assert.doesNotMatch(m, /\bdrop\b|\balter table\b|\brename\b/i, 'new tables only, so a rollback works');
  assert.match(m, /role\s+text not null check \(role in \('owner', 'editor'\)\)/);
  assert.match(m, /token_hash\s+text not null unique/);
  assert.match(m, /create unique index if not exists chat_invites_open_idx on chat_invites \(org, email\) where accepted_at is null and revoked_at is null;/);
  assert.match(m, /primary key \(org, question_norm\)/, 'review marks are per organization');
}

// ---------- Menu and privacy ----------
{
  assert.match(flat(read('src/app/api/me/route.ts')), /const isChatMember = a && !a\.impersonatedBy \? \(await memberOrgs\(a\.id\)\)\.length > 0 : false;/);
  assert.match(read('src/components/AccountMenu.tsx'), /me\.isChatMember \? \[\{ label: 'Chat admin', href: '\/chat-admin' \}\]/);
  assert.match(read('src/app/privacy/page.tsx'), /We also run the chat on other organizations&apos; websites/);
}

console.log('chat org admin tests passed');
