import { notFound } from 'next/navigation';
import LiveSearch from '@/components/LiveSearch';
import { Container, DetailHeader } from '@/components';
import { db } from '@/lib/server/db';
import { fmtDate } from '@/lib/server/queries';
import { isAdmin, needsStepUp, requireAccount } from '@/lib/server/session';
import { btn, Notice, ReauthBanner, StatusPill } from '../motiv/ui';
import { setAskStatus } from './actions';

export const metadata = { title: 'Ask Emruz', robots: { index: false } };

interface Row {
  id: string;
  email: string;
  app: string;
  app_version: string | null;
  kb_version: string | null;
  question: string;
  details: Record<string, string>;
  status: 'new' | 'answered' | 'closed';
  created_at: Date;
  handled_by: string | null;
}

// Ask Emruz (#98): support questions sent from Motiv, Motiv Brain or the website, newest first. Reply by email.
export default async function AskAdmin({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const sp = await searchParams;
  const account = await requireAccount('/admin/ask');
  if (!isAdmin(account)) notFound();
  const locked = needsStepUp(account);
  const rows = await db()<Row[]>`
    select q.id, a.email, q.app, q.app_version, q.kb_version, q.question, q.details, q.status, q.created_at, q.handled_by
    from ask_emruz q join accounts a on a.id = q.account_id
    order by q.status = 'new' desc, q.created_at desc limit 200`;
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Admin', href: '/admin/motiv' }, { label: 'Ask Emruz' }]}
        title="Ask Emruz"
        summary="Support questions people chose to send from the apps. Each was emailed to the support address; reply from there. Kept 13 months."
      />
      <section className="py-8">
        <Container>
          {locked && <ReauthBanner next="/admin/ask" />}
          <Notice msg={sp.msg} />
          {rows.length === 0 && <p className="text-gray-600">No questions yet.</p>}
          <LiveSearch placeholder="Search questions" className="max-w-xl mb-6" />
          <ul data-search-list className="space-y-4">
            {rows.map((r) => (
              <li key={r.id} className="rounded-xl border border-gray-200 p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold text-gray-900">
                    <a href={`mailto:${r.email}`} className="text-blue-700">{r.email}</a>
                    <span className="font-normal text-gray-500"> · {r.app}{r.app_version ? ` ${r.app_version}` : ''}{r.kb_version ? ` · KB ${r.kb_version}` : ''}</span>
                  </p>
                  <p className="flex items-center gap-2 text-xs text-gray-500">
                    {fmtDate(r.created_at)}
                    <StatusPill tone={r.status === 'new' ? 'warn' : 'muted'}>{r.status === 'new' ? 'New' : r.status === 'answered' ? 'Answered' : 'Closed'}</StatusPill>
                  </p>
                </div>
                <p className="mt-3 whitespace-pre-wrap text-gray-800">{r.question}</p>
                {Object.keys(r.details).length > 0 && (
                  <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 text-sm text-gray-600">
                    {Object.entries(r.details).map(([k, v]) => (
                      <div key={k} className="contents"><dt className="font-mono">{k}</dt><dd className="break-words">{v}</dd></div>
                    ))}
                  </dl>
                )}
                <form action={setAskStatus} className="mt-3 flex flex-wrap gap-2" data-search-ignore>
                  <input type="hidden" name="id" value={r.id} />
                  <fieldset disabled={locked} className="flex flex-wrap gap-2">
                    {r.status !== 'answered' && <button name="status" value="answered" className={btn}>Mark answered</button>}
                    {r.status !== 'closed' && <button name="status" value="closed" className={btn}>Close</button>}
                    {r.status !== 'new' && <button name="status" value="new" className={btn}>Reopen</button>}
                  </fieldset>
                </form>
              </li>
            ))}
          </ul>
        </Container>
      </section>
    </>
  );
}
