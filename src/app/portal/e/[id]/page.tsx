import Link from 'next/link';
import { notFound } from 'next/navigation';
import { FileText, Link2 } from 'lucide-react';
import { DetailHeader, Container } from '@/components';
import { db } from '@/lib/server/db';
import { isUuid } from '@/lib/server/api';
import { requireAccount } from '@/lib/server/session';
import { getEngagement, getRequests, isClientContact, staffRole } from '@/lib/server/workbench';
import EvidenceUpload from '@/components/assessment/EvidenceUpload';
import RequestGroup from '@/components/assessment/RequestGroup';
import { groupByErlArea } from '@/content/obligations';
import { clientAddLink } from '../../actions';

export const metadata = { title: 'Engagement', robots: { index: false } };

const when = (d: Date) => new Date(d).toLocaleDateString('en-US', { dateStyle: 'medium', timeZone: 'America/Los_Angeles' });

export default async function PortalEngagement({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const account = await requireAccount(`/portal/e/${id}`);
  if (!isUuid(id)) notFound();
  const client = await isClientContact(account.id, id);
  if (!client && !(await staffRole(account))) notFound();
  const e = await getEngagement(id);
  if (!e) notFound();
  const sp = await searchParams;
  const [requests, reports, mine] = await Promise.all([
    getRequests(id),
    db()<{ id: string; version: number; sent_at: Date }[]>`select id, version, sent_at from reports where engagement_id = ${id} and status = 'sent' order by version desc`,
    db()<{ id: string; title: string; kind: string; created_at: Date; request_id: string | null }[]>`
      select id, title, kind, created_at, request_id from evidence where engagement_id = ${id} and from_client order by created_at desc`,
  ]);
  const open = requests.filter((r) => r.status === 'open');
  const { adhoc, groups } = groupByErlArea(requests);

  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Client portal', href: '/portal' }, { label: e.title }]}
        title={e.title}
        summary={`${e.client_name}${e.lead_email ? ` · your assessor: ${e.lead_name || e.lead_email}` : ''}`}
      />
      <section className="py-8 bg-surface min-h-[50vh]">
        <Container>
          {!client && <p className="mb-4 text-sm bg-warning-surface border border-warning-line rounded-lg p-3">Staff preview of the client portal. Uploads here are disabled.</p>}
          {sp.error === 'url' && <p role="alert" className="mb-4 text-danger-strong font-semibold">Links must start with https://</p>}
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6 min-w-0">
              <div className="bg-page border border-line rounded-xl">
                <h2 className="font-bold text-heading p-4 border-b border-line">Evidence requests {open.length > 0 && <span className="text-warning-strong">({open.length} waiting)</span>}</h2>
                <ul className="divide-y divide-line">
                  {requests.length === 0 && <li className="p-4 text-sm text-muted">Nothing requested yet.</li>}
                  {adhoc.map((r) => (
                    <li key={r.id} className="p-4 space-y-3">
                      <div className="flex justify-between gap-3">
                        <p className="text-heading">{r.text}</p>
                        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border h-fit ${r.status === 'open' ? 'bg-warning-surface text-warning-strong border-warning-line' : 'bg-success-surface text-success-strong border-success-line'}`}>
                          {r.status === 'open' ? 'Waiting' : 'Received'}
                        </span>
                      </div>
                      {r.status === 'open' && client && (
                        <div className="grid md:grid-cols-2 gap-4 bg-surface rounded-lg p-3">
                          <p className="text-xs text-body md:col-span-2">Files and links you share are used to deliver your assessment. See our <Link href="/privacy" className="underline">privacy policy</Link>.</p>
                          <EvidenceUpload engagementId={id} requestId={r.id} compact />
                          <form action={clientAddLink} className="flex gap-2">
                            <input type="hidden" name="id" value={id} />
                            <input type="hidden" name="request_id" value={r.id} />
                            <input name="url" type="url" required placeholder="Or paste a link (https://…)" className="flex-1 px-3 py-2 border border-input rounded-lg text-sm" />
                            <button className="px-3 py-2 rounded-lg border border-input text-sm font-semibold">Share</button>
                          </form>
                        </div>
                      )}
                    </li>
                  ))}
                  {groups.map((g) => (
                    <li key={g.area} className="p-4">
                      <details open={groups.length === 1}>
                        <summary className="flex justify-between gap-3 cursor-pointer">
                          <span className="font-semibold text-heading">{g.area}</span>
                          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border h-fit whitespace-nowrap ${g.waiting ? 'bg-warning-surface text-warning-strong border-warning-line' : 'bg-success-surface text-success-strong border-success-line'}`}>
                            {g.waiting ? `${g.waiting} of ${g.requests.length} waiting` : 'All received'}
                          </span>
                        </summary>
                        <div className="mt-3">
                          <RequestGroup
                            engagementId={id}
                            readOnly={!client}
                            linkAction={clientAddLink}
                            requests={g.requests.map((r) => ({ id: r.id, label: r.erl_id!, text: r.text, status: r.status }))}
                          />
                        </div>
                      </details>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="bg-page border border-line rounded-xl">
                <h2 className="font-bold text-heading p-4 border-b border-line">What you have shared</h2>
                <ul className="divide-y divide-line">
                  {mine.length === 0 && <li className="p-4 text-sm text-muted">Nothing yet.</li>}
                  {mine.map((m) => (
                    <li key={m.id} className="p-4 flex justify-between text-sm">
                      <a href={`/api/evidence/${m.id}`} target="_blank" rel="noreferrer" className="text-primary hover:underline inline-flex items-center gap-1.5">
                        {m.kind === 'link' ? <Link2 className="w-4 h-4" /> : <FileText className="w-4 h-4" />} {m.title}
                      </a>
                      <span className="text-muted">{when(m.created_at)}</span>
                    </li>
                  ))}
                </ul>
                {client && (
                  <div className="p-4 border-t border-line">
                    <p className="text-sm font-semibold text-heading mb-2">Share something else</p>
                    <p className="text-xs text-body mb-2">Files and links you share are used to deliver your assessment. See our <Link href="/privacy" className="underline">privacy policy</Link>.</p>
                    <EvidenceUpload engagementId={id} compact />
                  </div>
                )}
              </div>
            </div>

            <div className="bg-page border border-line rounded-xl p-5 h-fit">
              <h2 className="font-bold text-heading mb-2">Reports</h2>
              {reports.length === 0 ? (
                <p className="text-sm text-body">Your report will appear here when it is ready. We will email you.</p>
              ) : (
                <ul className="space-y-2">
                  {reports.map((r) => (
                    <li key={r.id}>
                      <Link href={`/portal/e/${id}/report/${r.id}`} className="text-primary font-semibold hover:underline">Report v{r.version}</Link>
                      <span className="text-sm text-muted"> · {when(r.sent_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}
