import { Container, DetailHeader } from '@/components';
import { orgEntries, orgKbs, orgReview } from '@/modules/chat';
import { fmtDate } from '@/lib/server/queries';
import { btn, Notice, ReauthBanner } from '@/app/admin/motiv/ui';
import { member, orgPath } from '../../member';
import { addWordingAction, markDoneAction } from '../../actions';

export const metadata = { title: 'Review questions', robots: { index: false } };

// What visitors asked that the chat didn't answer well (#102). Fix one in two clicks: pick the entry
// that answers it and "Add this wording", or "Answer this" with a new entry.
export default async function OrgReview({ params, searchParams }: { params: Promise<{ org: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { org } = await params;
  const sp = await searchParams;
  const back = orgPath(org, '/review');
  const { ctx, locked, reauth } = await member(org, back);
  const [review, kbs] = await Promise.all([orgReview(ctx), orgKbs(ctx)]);
  const options = (await Promise.all(kbs.map(async (k) => (await orgEntries(ctx, k)).entries.map((e) => ({ value: `${k.key}/${e.key}`, label: `${kbs.length > 1 ? `${k.name}: ` : ''}${e.question}` }))))).flat();
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Chat admin', href: '/chat-admin' }, { label: ctx.orgName, href: orgPath(org) }, { label: 'Review' }]}
        title="Review questions"
        summary="Last 30 days: questions the chat couldn't answer or wasn't sure about, and answers rated not helpful. Changes go to the draft; publish to make them live."
      />
      <section className="py-8">
        <Container className="space-y-8">
          {reauth && <ReauthBanner next={back} />}
          <Notice msg={sp.msg} error={!!sp.err} />
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Questions</h2>
            {review.questions.length === 0 ? (
              <p className="mt-2 text-sm text-gray-700">Nothing waiting.</p>
            ) : (
              <ul className="mt-3 divide-y divide-gray-200 rounded-xl border border-gray-200">
                {review.questions.map((q) => (
                  <li key={q.norm} className="space-y-3 p-4">
                    <p className="text-gray-900">
                      <span className="font-semibold">{q.question}</span>{' '}
                      <span className="text-sm text-gray-600">
                        {q.count} time{q.count === 1 ? '' : 's'}, last {fmtDate(q.last)} · {q.kind === 'none' ? 'no answer' : `answered unsure${q.entry ? ` with ${q.entry}` : ''}`}
                      </span>
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      {options.length > 0 && (
                        <form action={addWordingAction} className="flex flex-wrap items-center gap-2">
                          <input type="hidden" name="org" value={org} />
                          <input type="hidden" name="norm" value={q.norm} />
                          <input type="hidden" name="question" value={q.question} />
                          <label htmlFor={`t-${q.norm}`} className="sr-only">Entry that answers it</label>
                          <select id={`t-${q.norm}`} name="target" required defaultValue="" disabled={locked} className="max-w-xs rounded-md border border-gray-300 px-2 py-2 text-sm">
                            <option value="" disabled>Entry that answers it...</option>
                            {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                          </select>
                          <button disabled={locked} className="rounded-md bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">Add this wording</button>
                        </form>
                      )}
                      {kbs.length > 0 && (
                        <form action={orgPath(org, '/answer')} className="flex flex-wrap items-center gap-2">
                          <input type="hidden" name="q" value={q.question} />
                          <input type="hidden" name="norm" value={q.norm} />
                          {kbs.length === 1 ? (
                            <input type="hidden" name="kb" value={kbs[0].key} />
                          ) : (
                            <>
                              <label htmlFor={`a-${q.norm}`} className="sr-only">Knowledge base for the new entry</label>
                              <select id={`a-${q.norm}`} name="kb" defaultValue={kbs[0].key} className="rounded-md border border-gray-300 px-2 py-2 text-sm">
                                {kbs.map((k) => <option key={k.key} value={k.key}>{k.name}</option>)}
                              </select>
                            </>
                          )}
                          <button className={btn}>Answer this</button>
                        </form>
                      )}
                      <form action={markDoneAction}>
                        <input type="hidden" name="org" value={org} />
                        <input type="hidden" name="norm" value={q.norm} />
                        <button disabled={locked} className={btn}>Done</button>
                      </form>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Rated not helpful</h2>
            {review.lowRated.length === 0 ? (
              <p className="mt-2 text-sm text-gray-700">Nothing rated mostly not helpful.</p>
            ) : (
              <ul className="mt-3 divide-y divide-gray-200 rounded-xl border border-gray-200">
                {review.lowRated.map((r) => (
                  <li key={r.entry} className="p-4 text-sm">
                    <p className="font-semibold text-gray-900">{r.question ?? r.entry}</p>
                    <p className="text-gray-600">{r.down} not helpful, {r.up} helpful · asked as: {r.examples.join(' · ')}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Container>
      </section>
    </>
  );
}
