import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Container, DetailHeader } from '@/components';
import { LOW_CONFIDENCE, REVIEW_DAYS, faqHash } from '@/lib/server/chat/core';
import { reviewData, type ReviewQuestion } from '@/lib/server/chat/admin';
import { ask, type ChatAnswer } from '@/lib/server/chat/faq';
import { DRAFT, toFaq } from '@/lib/server/kb/core';
import { currentVersion, entriesOf } from '@/lib/server/kb/store';
import { fmtDate } from '@/lib/server/queries';
import { isAdmin, needsStepUp, requireAccount } from '@/lib/server/session';
import { btn, Notice, ReauthBanner } from '../../motiv/ui';
import { markQuestionDone } from '../actions';

export const metadata = { title: 'Chat review', robots: { index: false } };

const ALL = ['public', 'customer', 'partner', 'staff', 'admin'] as const;

function Now({ label, answer }: { label: string; answer: ChatAnswer }) {
  return (
    <span className="mr-3">
      {label}:{' '}
      {answer.kind === 'faq' ? (
        <Link href={`/admin/faq/${answer.key}`} className="font-mono text-blue-700 hover:underline">{answer.key}</Link>
      ) : answer.kind === 'page' ? (
        <span className="font-mono">{answer.path}</span>
      ) : (
        <span className="text-amber-800">no answer</span>
      )}{' '}
      ({answer.confidence})
    </span>
  );
}

type Row = ReviewQuestion & { live: ChatAnswer; draft: ChatAnswer };

function Questions({ rows, empty, locked, current }: { rows: Row[]; empty: string; locked: boolean; current: string | null }) {
  if (!rows.length) return <p className="text-sm text-gray-600">{empty}</p>;
  return (
    <ul className="divide-y divide-gray-200 rounded-xl border border-gray-200">
      {rows.map((r) => (
        <li key={`${r.norm}-${r.faq_key}`} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <p className="font-medium text-gray-900">{r.question}</p>
            <p className="text-xs text-gray-500">
              Asked {r.count} {r.count === 1 ? 'time' : 'times'}, last {fmtDate(r.last)}
              {r.versions.length > 0 && <> · in {r.versions.join(', ')}</>}
              {r.faq_key && <> · answered with <span className="font-mono">{r.faq_key}</span></>}
              {r.confidence !== null && <> ({r.confidence})</>}
            </p>
            <p className="mt-1 text-xs text-gray-700">
              Now <Now label={current ?? 'live'} answer={r.live} />
              <Now label="draft" answer={r.draft} />
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/admin/faq/new?q=${encodeURIComponent(r.question)}&done=${encodeURIComponent(r.norm)}`} className="px-3 py-2 rounded-md text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700">
              Answer this
            </Link>
            <form action={markQuestionDone}>
              <input type="hidden" name="norm" value={r.norm} />
              <button disabled={locked} className={btn}>Done</button>
            </form>
          </div>
        </li>
      ))}
    </ul>
  );
}

// Chat review (#97, #98): what people asked, which version answered, and what the live version and the draft answer now.
export default async function ChatReview({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const sp = await searchParams;
  const account = await requireAccount('/admin/faq/review');
  if (!isAdmin(account)) notFound();
  const locked = needsStepUp(account);
  const [r, current] = await Promise.all([reviewData(), currentVersion()]);
  const now = async (rows: ReviewQuestion[]): Promise<Row[]> =>
    Promise.all(
      rows.map(async (q) => {
        const [live, draft] = await Promise.all([
          ask(q.question, { audiences: [...ALL], signedIn: true, version: current }),
          ask(q.question, { audiences: [...ALL], signedIn: true, version: DRAFT }),
        ]);
        return { ...q, live: live.answer, draft: draft.answer };
      }),
    );
  const [unanswered, lowConfidence] = await Promise.all([now(r.unanswered), now(r.lowConfidence)]);
  // Has a low-rated entry changed since the version that was rated?
  const versions = [...new Set(r.lowRated.map((x) => x.kb_version).filter((v): v is string => !!v))];
  const byVersion = new Map(await Promise.all([...versions, ...(current ? [current] : []), DRAFT].map(async (v) => [v, await entriesOf(v)] as const)));
  const hash = (v: string | null, key: string) => {
    const e = v ? byVersion.get(v)?.find((x) => x.key === key) : undefined;
    return e ? faqHash(toFaq(e)) : null;
  };
  const t = r.totals;
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Knowledge base', href: '/admin/faq' }, { label: 'Review' }]}
        title="Chat review"
        summary={`The last ${REVIEW_DAYS} days: ${t.questions} questions, ${t.answered} answered, ${t.unanswered} not, ${t.rated_up} rated helpful, ${t.rated_down} not helpful, ${t.leads} confirmed leads.`}
        sections={[
          { label: 'By version', href: '#by-version' },
          { label: 'Unanswered', href: '#unanswered' },
          { label: 'Low confidence', href: '#low-confidence' },
          { label: 'Low rated', href: '#low-rated' },
        ]}
      />
      <section className="py-8">
        <Container className="space-y-10">
          {locked && <ReauthBanner next="/admin/faq/review" />}
          <Notice msg={sp.msg} />
          <div id="by-version" className="scroll-mt-20">
            <h2 className="mb-3 text-xl font-bold text-gray-900">By version</h2>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead><tr className="text-left text-gray-500"><th className="py-1 pr-4">Version</th><th className="pr-4">Questions</th><th className="pr-4">Answered</th><th className="pr-4">Helpful</th><th>Not helpful</th></tr></thead>
                <tbody>
                  {r.byVersion.map((v) => (
                    <tr key={v.kb_version ?? 'none'} className="border-t border-gray-100">
                      <td className="py-1 pr-4 font-mono">{v.kb_version ?? '(none)'}{v.kb_version === current && ' (live)'}</td>
                      <td className="pr-4">{v.questions}</td>
                      <td className="pr-4">{v.questions ? Math.round((100 * v.answered) / v.questions) : 0}%</td>
                      <td className="pr-4">{v.rated_up}</td>
                      <td>{v.rated_down}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div id="unanswered" className="scroll-mt-20">
            <h2 className="mb-3 text-xl font-bold text-gray-900">Unanswered</h2>
            <Questions rows={unanswered} empty="Nothing unanswered." locked={locked} current={current} />
          </div>
          <div id="low-confidence" className="scroll-mt-20">
            <h2 className="mb-1 text-xl font-bold text-gray-900">Low confidence</h2>
            <p className="mb-3 text-sm text-gray-600">Answered with confidence under {LOW_CONFIDENCE}.</p>
            <Questions rows={lowConfidence} empty="Nothing answered with low confidence." locked={locked} current={current} />
          </div>
          <div id="low-rated" className="scroll-mt-20">
            <h2 className="mb-1 text-xl font-bold text-gray-900">Low rated</h2>
            <p className="mb-3 text-sm text-gray-600">Entries rated not helpful at least as often as helpful, per version.</p>
            {r.lowRated.length ? (
              <ul className="divide-y divide-gray-200 rounded-xl border border-gray-200">
                {r.lowRated.map((x) => {
                  const rated = hash(x.kb_version, x.faq_key);
                  const liveNow = hash(current, x.faq_key);
                  const draftNow = hash(DRAFT, x.faq_key);
                  const status = rated && liveNow && rated !== liveNow ? `changed in ${current}` : rated && draftNow && rated !== draftNow ? 'changed in the draft' : 'not changed since';
                  return (
                    <li key={`${x.faq_key}-${x.kb_version}`} className="p-4">
                      <Link href={`/admin/faq/${x.faq_key}`} className="font-semibold text-blue-700 hover:underline">{x.question ?? x.faq_key}</Link>
                      <p className="text-xs text-gray-500">
                        {x.kb_version ?? '(no version)'}: {x.down} not helpful, {x.up} helpful, last {fmtDate(x.last)} · {status}
                      </p>
                      {x.examples?.length > 0 && <p className="mt-1 text-sm text-gray-700">Asked as: {x.examples.join(' · ')}</p>}
                    </li>
                  );
                })}
              </ul>
            ) : <p className="text-sm text-gray-600">No entry is rated mostly unhelpful.</p>}
          </div>
        </Container>
      </section>
    </>
  );
}
