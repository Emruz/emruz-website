import { notFound } from 'next/navigation';
import { DetailHeader, Container } from '@/components';
import { isUuid } from '@/lib/server/api';
import { getEngagement, getEvidence, getRatings, getRequests, purgeDate, requireEngagementAccess } from '@/lib/server/workbench';
import { restoreEngagement } from '../../actions';
import { flagsFor, flagInfo } from '@/content/workbench';
import { frameworkFor } from '@/content/frameworks';
import { assessmentType } from '@/content/engagement-types';
import Tabs from './Tabs';
import { StatusBadge, fmtDate } from '../../ui';

export default async function EngagementLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { account, role } = await requireEngagementAccess(id, `/workbench/e/${id}`);
  if (!isUuid(id)) notFound();
  const e = await getEngagement(id);
  if (!e) notFound();
  const [ratings, evidence, requests] = await Promise.all([getRatings(id), getEvidence(id), getRequests(id)]);
  const linked = new Map<string, number>();
  for (const ev of evidence) for (const s of ev.subcategories) linked.set(s, (linked.get(s) ?? 0) + 1);
  const fw = frameworkFor(e.assessment_type);
  const blocking = fw.items.filter((s) =>
    flagsFor(ratings[s.id], linked.get(s.id) ?? 0).some((f) => flagInfo[f].blocks && f !== 'unrated'),
  ).length;

  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Workbench', href: '/workbench' }, { label: e.client_name }]}
        title={e.client_name}
        summary={`${e.title}${e.due_date ? ` · due ${fmtDate(e.due_date)}` : ''}${e.lead_email ? ` · lead ${e.lead_name || e.lead_email}` : ''}`}
      />
      <section className="py-6 bg-surface min-h-[70vh]">
        <Container>
          {e.deleted_at && (
            <div role="status" className="mb-4 p-4 rounded-lg border border-danger-line bg-danger-surface text-danger-strong flex flex-wrap items-center justify-between gap-3">
              <p>
                Marked for deletion by {e.deleted_by} on {fmtDate(e.deleted_at)}. It will be permanently deleted, with its evidence and reports, on{' '}
                <strong>{fmtDate(purgeDate(e.deleted_at))}</strong>. The client can no longer see it.
              </p>
              {(role === 'admin' || e.lead_account_id === account.id) && (
                <form action={restoreEngagement}>
                  <input type="hidden" name="id" value={id} />
                  <button className="px-4 py-2 rounded-lg font-semibold border border-danger-line bg-page hover:bg-danger-surface">Restore</button>
                </form>
              )}
            </div>
          )}
          <div className="flex items-center gap-2 mb-3">
            <StatusBadge status={e.status} />
            <span className="text-xs font-semibold text-body">{assessmentType(e.assessment_type).name}</span>
            {fw.usesProfile && <span className="text-xs text-muted">{({ 1: 'Essential', 2: 'Standard', 3: 'Advanced' } as Record<number, string>)[e.target_ig] ?? 'Standard'} target</span>}
          </div>
          <Tabs id={id} counts={{ flags: blocking, requests: requests.filter((r) => r.status === 'open').length, obligations: fw.type === 'security' }} />
          {children}
        </Container>
      </section>
    </>
  );
}
