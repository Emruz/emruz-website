import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DetailHeader, Container } from '@/components';
import { isUuid } from '@/lib/server/api';
import { purgeDate, requireStaff, seesAll, staffList } from '@/lib/server/workbench';
import { categories, inScope, profileSummary, selfContinueHref, tierOf } from '@/content/self-assessment';
import { obligationInfo, obligationsOf } from '@/content/obligation-keys';
import ResultsView from '@/app/assessments/self/ResultsView';
import PrintButton from '@/app/assessments/self/PrintButton';
import { editSelf, engagementFromSelf, markSelfDeleted, moveSelfToPartner, restoreSelf, toggleSelfFollowUp } from '../../actions';
import { partnerOptions } from '@/lib/server/partners';
import AssignSelect from '../../AssignSelect';
import { btn, btnGhost, card, fmtDate, fmtTime } from '../../ui';
import { selfAssessments } from '../data';
import Progress from '../Progress';

export const metadata = { title: 'Self-assessment', robots: { index: false } };

export default async function SelfAssessmentDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; moved?: string }> }) {
  const { id } = await params;
  const { account, role } = await requireStaff(`/workbench/self/${id}`);
  if (!isUuid(id)) notFound();
  const all = seesAll(role);
  const [r] = await selfAssessments({ accountId: account.id, all, id });
  if (!r) notFound();
  const sp = await searchParams;
  const [staff, partners] = all ? await Promise.all([staffList(), partnerOptions()]) : [[], []];
  const people = [{ account_id: account.id, label: account.name || account.email }, ...staff.filter((s) => s.account_id !== account.id).map((s) => ({ account_id: s.account_id, label: s.name || s.email }))];
  const ig = tierOf(r.target_ig, r.profile);
  const qs = categories.flatMap((c) => inScope(c, ig, r.profile));
  const answered = qs.filter((q) => q.id in r.answers).length;
  const continueHref = selfContinueHref(r, account.id, role);
  const first = r.full_name.split(' ')[0];

  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Workbench', href: '/workbench' }, { label: 'Self-assessments', href: '/workbench/self' }, { label: r.company }]}
        title={r.company}
        summary={`${r.performed_by_label ? `Guided by ${r.performed_by_label} on behalf of ${r.full_name}` : `Self-assessment by ${r.full_name}`}${r.job_title ? `, ${r.job_title}` : ''}. ${r.status === 'completed' ? `Completed ${fmtDate(r.completed_at)}.` : 'In progress.'}`}
      />
      <section className="py-8 bg-surface min-h-[60vh]">
        <Container>
          {r.deleted_at && (
            <div role="status" className="mb-4 p-4 rounded-lg border border-danger-line bg-danger-surface text-danger-strong flex flex-wrap items-center justify-between gap-3">
              <p>
                Marked for deletion by {r.deleted_by} on {fmtDate(r.deleted_at)}. It will be permanently deleted on{' '}
                <strong>{fmtDate(purgeDate(r.deleted_at))}</strong>.
              </p>
              {(role === 'admin' || r.assigned_to === account.id) && (
                <form action={restoreSelf}>
                  <input type="hidden" name="id" value={r.id} />
                  <button className={btnGhost}>Restore</button>
                </form>
              )}
            </div>
          )}
          {sp.error === 'incomplete' && <p role="alert" className="mb-4 text-danger-strong font-semibold">The assessment must be completed before starting an engagement.</p>}
          {sp.error === 'draft' && (
            <p role="alert" className="mb-4 text-danger-strong font-semibold">
              {r.full_name} has another assessment in progress. Finish or delete it before editing this one.
            </p>
          )}
          {sp.moved && <p role="status" className="mb-4 text-success-strong font-semibold">Customer moved.</p>}
          <div className={`${card} p-5 mb-6 grid md:grid-cols-4 gap-5 text-sm print:hidden`}>
            <div>
              <p className="text-muted">Customer</p>
              <p className="font-semibold text-heading">{r.full_name}</p>
              <p><a href={`mailto:${r.email}`} className="text-primary">{r.email}</a></p>
              {r.phone && <p className="text-body">{r.phone}</p>}
              <p className="text-xs text-muted mt-1">Consent given {fmtTime(r.consented_at)}</p>
              {r.performed_by_label && <p className="text-xs text-muted">Performed by {r.performed_by_label}</p>}
              {all ? (
                <form action={moveSelfToPartner} className="mt-3 flex items-center gap-2">
                  <input type="hidden" name="id" value={r.id} />
                  <label htmlFor="move-partner" className="text-xs text-muted">Partner</label>
                  <select id="move-partner" name="partner_id" defaultValue={r.partner_id ?? ''} className="text-xs border border-input rounded-full px-1 py-0.5">
                    <option value="">None (Emruz)</option>
                    {partners.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}{p.active ? '' : ' (deactivated)'}</option>
                    ))}
                  </select>
                  <button className="text-xs font-semibold text-primary">Move</button>
                </form>
              ) : (
                r.partner_name && <p className="text-xs text-muted mt-1">Partner: {r.partner_name}</p>
              )}
            </div>
            <div>
              <p className="text-muted">Profile</p>
              <p className="text-heading">{profileSummary(r.profile)}</p>
              <p className="text-muted mt-2">Obligations</p>
              <p className="text-heading">{obligationsOf(r.profile).length ? obligationsOf(r.profile).map((k) => obligationInfo[k].short).join(', ') : 'None chosen'}</p>
            </div>
            <div>
              <p className="text-muted mb-1">Analyst</p>
              {all ? <AssignSelect id={r.id} value={r.assigned_to} staff={people} /> : <p className="text-heading">{r.assigned_label}</p>}
              {r.status === 'completed' && !r.engagement_id && (
                <form action={toggleSelfFollowUp} className="mt-3">
                  <input type="hidden" name="id" value={r.id} />
                  <button className="text-xs font-semibold text-primary">
                    {r.followed_up_at ? `Followed up ${fmtDate(r.followed_up_at)} (undo)` : 'Mark followed up'}
                  </button>
                </form>
              )}
            </div>
            <div className="flex flex-col gap-2 md:items-end">
              {r.engagement_id ? (
                <Link href={`/workbench/e/${r.engagement_id}`} className={btn}>Open engagement</Link>
              ) : r.status === 'completed' && !r.deleted_at ? (
                <form action={engagementFromSelf}>
                  <input type="hidden" name="id" value={r.id} />
                  <button className={btn}>Start engagement</button>
                </form>
              ) : null}
              {r.status === 'completed' && <PrintButton />}
              {r.status === 'completed' && !r.deleted_at && (all || r.performed_by === account.id || r.assigned_to === account.id) && (
                <form action={editSelf}>
                  <input type="hidden" name="id" value={r.id} />
                  <button className={btnGhost}>Edit assessment</button>
                </form>
              )}
              {!r.deleted_at && (role === 'admin' || r.assigned_to === account.id) && (
                <form action={markSelfDeleted}>
                  <input type="hidden" name="id" value={r.id} />
                  <button className="text-xs text-muted hover:text-danger-strong">Mark for deletion</button>
                </form>
              )}
              {!r.engagement_id && r.status === 'completed' && (
                <p className="text-xs text-muted md:text-right max-w-56">Creates the client, adds {r.full_name.split(' ')[0]} as a portal contact and pre-fills the NIST CSF ratings.</p>
              )}
            </div>
          </div>

          {r.status === 'completed' ? (
            <ResultsView answers={r.answers} profile={r.profile} tier={ig} staffView />
          ) : (
            <div className={`${card} p-6`}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="font-semibold text-heading">Not finished yet</p>
                  <p className="text-sm text-body mt-1">
                    {answered} of {qs.length} questions answered. Last saved {fmtTime(r.updated_at)}. The score appears when {continueHref === '/assessments/self' ? 'you complete' : `${first} completes`} it.
                  </p>
                </div>
                {continueHref ? (
                  <Link href={continueHref} className={btn}>{continueHref === '/assessments/self' ? 'Continue' : 'Continue guided assessment'}</Link>
                ) : (
                  <Link href={`mailto:${r.email}`} className={btnGhost}>Email {first}</Link>
                )}
              </div>
              <Progress answers={r.answers} profile={r.profile} tier={ig} />
            </div>
          )}
        </Container>
      </section>
    </>
  );
}
