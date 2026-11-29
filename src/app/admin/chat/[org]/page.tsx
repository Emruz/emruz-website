import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Container, DetailHeader } from '@/components';
import { OPERATOR_EVENTS, SITE_KEY, canSuspend, operatorOrg } from '@/modules/chat';
import { db } from '@/lib/server/db';
import { fmtDate } from '@/lib/server/queries';
import { isAdmin, needsStepUp, requireAccount } from '@/lib/server/session';
import { Notice, ReauthBanner, StatusPill, btn, danger } from '../../motiv/ui';
import { setOrgActiveAction } from '../actions';

export const metadata = { title: 'Chat customer', robots: { index: false } };

interface EventRow {
  id: string;
  at: Date;
  kind: string;
  actor: string | null;
  detail: Record<string, unknown> | null;
}

const fmt = (d: Date) => new Date(d).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', dateStyle: 'medium', timeStyle: 'short' });
const what = (kind: string) => kind.replace(/^chat_/, '').replace(/_/g, ' ');

// Chat operator (#105): one organization's sites, bots, knowledge bases, people and activity, and suspend or resume.
export default async function ChatOperatorOrg({ params, searchParams }: { params: Promise<{ org: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { org: key } = await params;
  const sp = await searchParams;
  const back = `/admin/chat/${key}`;
  const account = await requireAccount(back);
  if (!isAdmin(account) || account.impersonatedBy || !SITE_KEY.test(key)) notFound();
  const d = await operatorOrg(key);
  if (!d) notFound();
  const locked = needsStepUp(account);
  const sql = db();
  const [events, emails] = await Promise.all([
    sql<EventRow[]>`select id::text, at, kind, actor, detail from events where detail->>'org' = ${key} and starts_with(kind, 'chat_') order by at desc limit 60`,
    sql<{ id: string; email: string }[]>`select id, email from accounts where id = any(${d.members.map((m) => m.account_id)}::uuid[])`,
  ]);
  const emailOf = new Map(emails.map((e) => [e.id, e.email]));
  const history = events.filter((e) => (OPERATOR_EVENTS as readonly string[]).includes(e.kind));
  const activity = events.filter((e) => !(OPERATOR_EVENTS as readonly string[]).includes(e.kind)).slice(0, 30);
  const o = d.org;
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Admin', href: '/admin/motiv' }, { label: 'Chat customers', href: '/admin/chat' }, { label: o.name }]}
        title={o.name}
        summary={`${o.key} · created ${fmtDate(o.created_at)} · last 30 days: ${o.questions} questions, ${o.leads} leads${d.lastQuestion ? ` · last question ${fmt(d.lastQuestion)}` : ''}`}
      />
      <section className="py-8">
        <Container className="space-y-8">
          {locked && canSuspend(o) && <ReauthBanner next={back} />}
          <Notice msg={sp.msg} error={!!sp.err} />

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-gray-200 p-5">
            <div>
              <p className="text-sm text-gray-700">
                Status:{' '}
                {o.kind === 'host' ? <StatusPill tone="info">Emruz</StatusPill> : o.active ? <StatusPill tone="good">Active</StatusPill> : <StatusPill tone="bad">Suspended</StatusPill>}
              </p>
              <p className="mt-2 max-w-xl text-sm text-gray-600">
                {o.kind === 'host'
                  ? "Emruz's own organization can't be suspended."
                  : o.active
                    ? 'Suspending turns its chat off on every site within a minute, stops its digest, and makes Chat admin read-only for its members.'
                    : 'Its chat is off on every site and its members can only read. Resuming brings it back within a minute.'}
              </p>
            </div>
            {canSuspend(o) && (
              <form action={setOrgActiveAction}>
                <input type="hidden" name="org" value={o.key} />
                <input type="hidden" name="active" value={o.active ? 'false' : 'true'} />
                <button disabled={locked} className={`${o.active ? danger : btn} disabled:opacity-50`}>{o.active ? 'Suspend' : 'Resume'}</button>
              </form>
            )}
          </div>

          <div>
            <h2 className="text-lg font-semibold text-gray-900">Sites</h2>
            {d.sites.length === 0 ? (
              <p className="mt-2 text-sm text-gray-700">No sites yet.</p>
            ) : (
              <ul className="mt-3 divide-y divide-gray-200 rounded-xl border border-gray-200">
                {d.sites.map((s) => (
                  <li key={s.key} className="p-4 text-sm">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-gray-900">{s.name}</span>
                      <span className="font-mono text-xs text-gray-500">{s.key}</span>
                      {!s.active && <StatusPill tone="muted">Off</StatusPill>}
                      {s.default_bot && <span className="text-gray-600">default bot {s.default_bot}</span>}
                    </p>
                    <p className="mt-1 break-all font-mono text-xs text-gray-600">{s.allowed_origins.length ? s.allowed_origins.join(', ') : 'No allowed origins'}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="grid gap-8 md:grid-cols-2">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Bots</h2>
              {d.bots.length === 0 ? (
                <p className="mt-2 text-sm text-gray-700">No bots yet.</p>
              ) : (
                <ul className="mt-3 divide-y divide-gray-200 rounded-xl border border-gray-200">
                  {d.bots.map((b) => (
                    <li key={b.key} className="p-4 text-sm">
                      <span className="font-semibold text-gray-900">{b.name}</span> <span className="font-mono text-xs text-gray-500">{b.key}</span>
                      {!b.active && <> <StatusPill tone="muted">Off</StatusPill></>}
                      <p className="mt-1 text-gray-600">{b.kbs.length ? `Answers from ${b.kbs.join(', ')}` : 'No knowledge bases'}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Knowledge bases</h2>
              {d.kbs.length === 0 ? (
                <p className="mt-2 text-sm text-gray-700">No knowledge bases yet.</p>
              ) : (
                <ul className="mt-3 divide-y divide-gray-200 rounded-xl border border-gray-200">
                  {d.kbs.map((k) => (
                    <li key={k.key} className="p-4 text-sm">
                      <span className="font-semibold text-gray-900">{k.name}</span> <span className="font-mono text-xs text-gray-500">{k.key}</span>
                      <span className="ml-2 text-gray-600">{k.source === 'github' ? 'emruz-kb' : k.hold ? `held at ${k.hold}` : 'newest version'}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-gray-900">People</h2>
            <ul className="mt-3 divide-y divide-gray-200 rounded-xl border border-gray-200">
              {d.members.map((m) => (
                <li key={m.account_id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                  <span className="break-all text-gray-900">{emailOf.get(m.account_id) ?? 'Deleted account'}</span>
                  <span className="text-gray-600">{m.role} since {fmtDate(m.created_at)}</span>
                </li>
              ))}
              {d.invites.map((i) => (
                <li key={`${i.email}-${i.role}`} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                  <span className="break-all text-gray-700">{i.email}</span>
                  <span className="text-gray-600">invited as {i.role}, expires {fmtDate(i.expires_at)}</span>
                </li>
              ))}
              {d.members.length + d.invites.length === 0 && <li className="p-4 text-sm text-gray-700">No members or open invitations.</li>}
            </ul>
          </div>

          <div className="grid gap-8 md:grid-cols-2">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Created, suspended and resumed</h2>
              {history.length === 0 ? (
                <p className="mt-2 text-sm text-gray-700">Nothing recorded yet.</p>
              ) : (
                <ul className="mt-3 divide-y divide-gray-200 rounded-xl border border-gray-200">
                  {history.map((e) => (
                    <li key={e.id} className="p-4 text-sm">
                      <span className="font-semibold capitalize text-gray-900">{what(e.kind).replace(/^org /, '')}</span>
                      <span className="text-gray-600"> by {e.actor?.replace(/^admin:/, '') ?? 'unknown'}, {fmt(e.at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Recent activity</h2>
              {activity.length === 0 ? (
                <p className="mt-2 text-sm text-gray-700">No changes by members yet.</p>
              ) : (
                <ul className="mt-3 divide-y divide-gray-200 rounded-xl border border-gray-200">
                  {activity.map((e) => (
                    <li key={e.id} className="p-4 text-sm">
                      <span className="text-gray-900">{what(e.kind)}</span>
                      <span className="text-gray-600"> · {e.actor?.replace(/^(member|admin):/, '') ?? 'visitor'} · {fmt(e.at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          <p className="text-sm"><Link href="/admin/chat" className="text-blue-700 hover:underline">All chat customers</Link></p>
        </Container>
      </section>
    </>
  );
}
