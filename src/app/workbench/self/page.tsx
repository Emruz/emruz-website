import Link from 'next/link';
import LiveSearch from '@/components/LiveSearch';
import { DetailHeader, Container } from '@/components';
import { purgeDate, purgeDeleted, requireStaff, seesAll, staffList } from '@/lib/server/workbench';
import { categories, inScope, maturity, recommend, selfContinueHref, targetTier, tierInfo, tierOf } from '@/content/self-assessment';
import { addOnLabel, displayCode } from '@/content/packages';
import { obligationInfo, obligationsOf } from '@/content/obligation-keys';
import { WorkbenchNav, btn, card, fmtDate } from '../ui';
import { Plus } from 'lucide-react';
import AssignSelect from '../AssignSelect';
import { markSelfDeleted, restoreSelf, toggleSelfFollowUp } from '../actions';
import { selfAssessments, type SelfRow } from './data';

export const metadata = { title: 'Self-assessments', robots: { index: false } };

const live = (r: SelfRow) => !r.deleted_at;
const filters = [
  { key: 'all', label: 'All', test: live },
  { key: 'followup', label: 'Needs follow-up', test: (r: SelfRow) => live(r) && r.status === 'completed' && !r.followed_up_at && !r.engagement_id },
  { key: 'progress', label: 'In progress', test: (r: SelfRow) => live(r) && r.status === 'in_progress' },
  { key: 'unassigned', label: 'Unassigned', test: (r: SelfRow) => live(r) && !r.assigned_to },
  { key: 'deleted', label: 'Marked for deletion', test: (r: SelfRow) => !!r.deleted_at },
] as const;

function progress(r: SelfRow) {
  const qs = categories.flatMap((c) => inScope(c, targetTier(r.profile), r.profile));
  return Math.round((qs.filter((q) => q.id in r.answers).length / qs.length) * 100);
}

export default async function SelfAssessments({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const { account, role } = await requireStaff('/workbench/self');
  const all = seesAll(role);
  const sp = await searchParams;
  await purgeDeleted();
  const filter = filters.find((f) => f.key === sp.f) ?? filters[0];
  const [rows, staff] = await Promise.all([selfAssessments({ accountId: account.id, all }), all ? staffList() : Promise.resolve([])]);
  const people = [{ account_id: account.id, label: account.name || account.email }, ...staff.filter((s) => s.account_id !== account.id).map((s) => ({ account_id: s.account_id, label: s.name || s.email }))];
  const shown = rows.filter((r) => filter.test(r));

  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Workbench', href: '/workbench' }, { label: 'Self-assessments' }]}
        title="Workbench"
        summary={all ? 'Every self-assessment from registered visitors. Assign each to an analyst to follow up.' : 'Self-assessments assigned to you.'}
      />
      <section className="py-8 bg-surface min-h-[60vh]">
        <Container>
          <WorkbenchNav current="self" isAdmin={role === 'admin'} />
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex flex-wrap gap-2 text-sm">
            {filters
              .filter((f) => all || f.key !== 'unassigned')
              .map((f) => (
                <Link
                  key={f.key}
                  href={f.key === 'all' ? '/workbench/self' : `/workbench/self?f=${f.key}`}
                  className={`px-3 py-1.5 rounded-full border ${filter.key === f.key ? 'bg-dark text-on-dark border-dark' : 'bg-page border-input'}`}
                >
                  {f.label} <span className="opacity-60">{rows.filter((r) => f.test(r)).length}</span>
                </Link>
              ))}
          </div>
          <Link href="/workbench/self/new" className={btn}>
            <Plus className="w-4 h-4" /> Guided self-assessment
          </Link>
          </div>

<LiveSearch placeholder="Search self-assessments" className="max-w-md mb-4" />
          <div className={`${card} overflow-x-auto`}>
            <table data-search-list className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted border-b border-line">
                  <th className="p-3 font-medium">Organization</th>
                  <th className="p-3 font-medium">Result</th>
                  <th className="p-3 font-medium">Suggested</th>
                  <th className="p-3 font-medium">Obligations</th>
                  <th className="p-3 font-medium">Analyst</th>
                  <th className="p-3 font-medium">Follow-up</th>
                </tr>
              </thead>
              <tbody>
                {shown.length === 0 && (
                  <tr data-search-skip><td colSpan={6} className="p-6 text-muted">{all ? 'No self-assessments here.' : 'Nothing assigned to you yet.'}</td></tr>
                )}
                {shown.map((r) => {
                  const ig = tierOf(r.target_ig, r.profile);
                  const rec = r.status === 'completed' ? recommend(r.answers, ig, r.profile) : null;
                  return (
                    <tr key={r.id} className="border-b border-line last:border-0 align-top hover:bg-surface">
                      <td className="p-3">
                        <Link href={`/workbench/self/${r.id}`} className="font-semibold text-primary hover:underline">{r.company}</Link>
                        {r.partner_name && <span className="ml-2 text-xs font-semibold px-2 py-0.5 rounded-full bg-surface-tint text-primary">via {r.partner_name}</span>}
                        <p className="text-body">
                          {r.performed_by_label ? (
                            <>
                              <span className="font-semibold">{r.performed_by_label}</span> on behalf of <span className="font-semibold">{r.full_name}</span>
                            </>
                          ) : (
                            r.full_name
                          )}
                          {r.job_title && `, ${r.job_title}`}
                        </p>
                        <p className="text-xs text-muted">{r.email}{r.phone && ` · ${r.phone}`}</p>
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        {r.status === 'completed' ? (
                          <>
                            <p><span className={`text-lg font-bold ${maturity(r.score ?? 0).color}`}>{r.score}%</span> <span className="text-muted">{tierInfo[ig].name}</span></p>
                            <p className="text-xs text-muted">{fmtDate(r.completed_at)}</p>
                          </>
                        ) : (
                          <>
                            <p className="font-semibold text-warning-strong">In progress</p>
                            <p className="text-xs text-muted">{progress(r)}% answered · {fmtDate(r.updated_at)}</p>
                          </>
                        )}
                      </td>
                      <td className="p-3 text-xs">
                        {rec?.pkg && <p className="font-semibold text-heading">{displayCode(rec.pkg.code)}</p>}
                        {rec && rec.addOns.length > 0 && <p className="text-primary">+ {rec.addOns.map((a) => addOnLabel(a)).join(', ')}</p>}
                        {!rec && <span className="text-muted">–</span>}
                      </td>
                      <td className="p-3 text-xs text-body">
                        {obligationsOf(r.profile).length ? obligationsOf(r.profile).map((k) => obligationInfo[k].short).join(', ') : <span className="text-muted">–</span>}
                      </td>
                      <td className="p-3">
                        {all ? <AssignSelect id={r.id} value={r.assigned_to} staff={people} /> : <span className="text-body">{r.assigned_label}</span>}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        {r.deleted_at ? (
                          <div className="text-xs">
                            <p className="text-danger-strong font-semibold">Deletes {fmtDate(purgeDate(r.deleted_at))}</p>
                            <p className="text-muted">by {r.deleted_by}</p>
                            {(role === 'admin' || r.assigned_to === account.id) && (
                              <form action={restoreSelf}>
                                <input type="hidden" name="id" value={r.id} />
                                <button className="font-semibold text-primary mt-1">Restore</button>
                              </form>
                            )}
                          </div>
                        ) : r.engagement_id ? (
                          <Link href={`/workbench/e/${r.engagement_id}`} className="text-xs font-semibold text-success-strong hover:underline">Engagement started</Link>
                        ) : r.status === 'completed' ? (
                          <form action={toggleSelfFollowUp}>
                            <input type="hidden" name="id" value={r.id} />
                            {r.followed_up_at ? (
                              <button className="text-xs text-muted hover:text-heading" title={`Marked by ${r.followed_up_by}. Click to undo.`}>Followed up {fmtDate(r.followed_up_at)}</button>
                            ) : (
                              <button className="text-xs font-semibold px-3 py-1 rounded-full bg-primary text-on-primary hover:bg-primary-hover">Mark followed up</button>
                            )}
                          </form>
                        ) : selfContinueHref(r, account.id, role) ? (
                          <Link href={selfContinueHref(r, account.id, role)!} className="text-xs font-semibold px-3 py-1 rounded-full bg-primary text-on-primary hover:bg-primary-hover">Continue</Link>
                        ) : (
                          <span className="text-xs text-muted">–</span>
                        )}
                        {!r.deleted_at && (role === 'admin' || r.assigned_to === account.id) && (
                          <form action={markSelfDeleted} className="mt-1">
                            <input type="hidden" name="id" value={r.id} />
                            <button className="text-xs text-muted hover:text-danger-strong">Mark for deletion</button>
                          </form>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Container>
      </section>
    </>
  );
}
