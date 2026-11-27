import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Container, DetailHeader } from '@/components';
import { LOW_CONFIDENCE, REVIEW_DAYS } from '@/lib/server/chat/core';
import { reviewData, type ReviewQuestion } from '@/lib/server/chat/admin';
import { fmtDate } from '@/lib/server/queries';
import { isAdmin, needsStepUp, requireAccount } from '@/lib/server/session';
import { btn, Notice, ReauthBanner } from '../../motiv/ui';
import { markQuestionDone } from '../actions';

export const metadata = { title: 'Chat review', robots: { index: false } };

function Questions({ rows, empty, locked }: { rows: ReviewQuestion[]; empty: string; locked: boolean }) {
  if (!rows.length) return <p className="text-sm text-gray-600">{empty}</p>;
  return (
    <ul className="divide-y divide-gray-200 rounded-xl border border-gray-200">
      {rows.map((r) => (
        <li key={`${r.norm}-${r.faq_key}`} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <p className="font-medium text-gray-900">{r.question}</p>
            <p className="text-xs text-gray-500">
              Asked {r.count} {r.count === 1 ? 'time' : 'times'}, last {fmtDate(r.last)}
              {r.faq_key && <> · answered with <span className="font-mono">{r.faq_key}</span></>}
              {r.confidence !== null && <> · confidence {r.confidence}</>}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/admin/faq/new?q=${encodeURIComponent(r.question)}&done=${encodeURIComponent(r.norm)}`} className="px-3 py-2 rounded-md text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700">
              Answer this
            </Link>
            {r.faq_key && !r.faq_key.startsWith('/') && <Link href={`/admin/faq/${r.faq_key}`} className={btn}>Edit FAQ</Link>}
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

// Chat review (#97): what people asked that the bot couldn't answer well. Admin edits count as authoritative.
export default async function ChatReview({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const sp = await searchParams;
  const account = await requireAccount('/admin/faq/review');
  if (!isAdmin(account)) notFound();
  const locked = needsStepUp(account);
  const r = await reviewData();
  const t = r.totals;
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Chat FAQs', href: '/admin/faq' }, { label: 'Review' }]}
        title="Chat review"
        summary={`The last ${REVIEW_DAYS} days: ${t.questions} questions, ${t.answered} answered, ${t.unanswered} not, ${t.rated_up} rated helpful, ${t.rated_down} not helpful, ${t.leads} confirmed leads.`}
        sections={[
          { label: 'Conflicts', href: '#conflicts' },
          { label: 'Unanswered', href: '#unanswered' },
          { label: 'Low confidence', href: '#low-confidence' },
          { label: 'Low rated', href: '#low-rated' },
        ]}
      />
      <section className="py-8">
        <Container className="space-y-10">
          {locked && <ReauthBanner next="/admin/faq/review" />}
          <Notice msg={sp.msg} />
          <div id="conflicts" className="scroll-mt-20">
            <h2 className="mb-3 text-xl font-bold text-gray-900">Conflicts</h2>
            {r.conflicts.length ? (
              <ul className="space-y-2">
                {r.conflicts.map((c) => (
                  <li key={c.key}>
                    <Link href={`/admin/faq/${c.key}`} className="font-semibold text-blue-700 hover:underline">{c.question}</Link>{' '}
                    <span className="text-sm text-gray-600">{c.removed ? 'code file removed' : 'code changed since an admin edit'}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-gray-600">None. Code and admin versions agree.</p>}
          </div>
          <div id="unanswered" className="scroll-mt-20">
            <h2 className="mb-3 text-xl font-bold text-gray-900">Unanswered</h2>
            <Questions rows={r.unanswered} empty="Nothing unanswered." locked={locked} />
          </div>
          <div id="low-confidence" className="scroll-mt-20">
            <h2 className="mb-1 text-xl font-bold text-gray-900">Low confidence</h2>
            <p className="mb-3 text-sm text-gray-600">Answered, but with confidence under {LOW_CONFIDENCE}. Dropped once an admin edits the FAQ.</p>
            <Questions rows={r.lowConfidence} empty="Nothing answered with low confidence." locked={locked} />
          </div>
          <div id="low-rated" className="scroll-mt-20">
            <h2 className="mb-1 text-xl font-bold text-gray-900">Low rated</h2>
            <p className="mb-3 text-sm text-gray-600">FAQs rated not helpful at least as often as helpful. Dropped once an admin edits the FAQ.</p>
            {r.lowRated.length ? (
              <ul className="divide-y divide-gray-200 rounded-xl border border-gray-200">
                {r.lowRated.map((x) => (
                  <li key={x.faq_key} className="p-4">
                    <Link href={`/admin/faq/${x.faq_key}`} className="font-semibold text-blue-700 hover:underline">{x.question ?? x.faq_key}</Link>
                    <p className="text-xs text-gray-500">{x.down} not helpful, {x.up} helpful, last {fmtDate(x.last)}</p>
                    {x.examples?.length > 0 && <p className="mt-1 text-sm text-gray-700">Asked as: {x.examples.join(' · ')}</p>}
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-gray-600">No FAQ is rated mostly unhelpful.</p>}
          </div>
        </Container>
      </section>
    </>
  );
}
