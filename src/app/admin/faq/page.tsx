import Link from 'next/link';
import { notFound } from 'next/navigation';
import LiveSearch from '@/components/LiveSearch';
import { Container, DetailHeader } from '@/components';
import { ensureFaqsSynced } from '@/lib/server/chat/faq';
import { listFaqs, syncStatus } from '@/lib/server/chat/admin';
import { fmtDate } from '@/lib/server/queries';
import { isAdmin, requireAccount } from '@/lib/server/session';
import { btn, Notice, StatusPill } from '../motiv/ui';

export const metadata = { title: 'Chat FAQs', robots: { index: false } };

// Chat bot FAQs (#97): every FAQ the bot answers from, code and admin, with conflicts first.
export default async function FaqAdmin({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string }> }) {
  const sp = await searchParams;
  const account = await requireAccount('/admin/faq');
  if (!isAdmin(account)) notFound();
  await ensureFaqsSynced();
  const [faqs, status] = await Promise.all([listFaqs(), syncStatus()]);
  const conflicts = faqs.filter((f) => f.pending_hash).length;
  const problems = status.detail.problems ?? [];
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Admin', href: '/admin/motiv' }, { label: 'Chat FAQs' }]}
        title="Chat FAQs"
        summary="What the Questions chat answers from. Code FAQs come from content/faq; your edits win over code until you choose otherwise."
      />
      <section className="py-8">
        <Container>
          <Notice msg={sp.msg} error={!!sp.err} />
          <div className="mb-6 flex flex-wrap gap-2">
            <Link href="/admin/faq/new" className="px-3 py-2 rounded-md text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700">New FAQ</Link>
            <Link href="/admin/faq/review" className={btn}>Review questions</Link>
            <Link href="/admin/faq/synonyms" className={btn}>Synonyms</Link>
            <a href="/admin/faq/export" download className={btn}>Export Markdown</a>
            <Link href="/admin/faq/import" className={btn}>Import Markdown</Link>
          </div>
          <p className="mb-2 text-sm text-gray-600">
            {faqs.filter((f) => !f.retired_at).length} live FAQs
            {conflicts > 0 && <>, <span className="font-semibold text-amber-800">{conflicts} waiting for you to pick a version</span></>}.
            {' '}Last code sync {status.syncedAt ? fmtDate(status.syncedAt) : 'not yet'}; {status.pages} pages indexed.
          </p>
          {problems.length > 0 && (
            <div role="alert" className="mb-6 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">
              <p className="font-semibold">Some FAQ files in content/faq were skipped:</p>
              <ul className="mt-1 list-disc pl-5">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
            </div>
          )}
          <LiveSearch placeholder="Search FAQs" className="max-w-xl my-6" />
          <ul data-search-list className="divide-y divide-gray-200 rounded-xl border border-gray-200">
            {faqs.map((f) => (
              <li key={f.key} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <Link href={`/admin/faq/${f.key}`} className="font-semibold text-blue-700 hover:underline">{f.question}</Link>
                  <p className="text-xs text-gray-500 font-mono">{f.key} · {f.audience.join(', ')}</p>
                </div>
                <div className="flex flex-wrap gap-2" data-search-ignore>
                  {f.pending_hash && <StatusPill tone="warn">Code changed</StatusPill>}
                  {f.retired_at && <StatusPill tone="muted">Retired</StatusPill>}
                  {f.featured && <StatusPill tone="info">Offered first</StatusPill>}
                  <StatusPill tone={f.origin === 'admin' ? 'good' : f.admin_edited_at ? 'good' : 'muted'}>
                    {f.origin === 'admin' ? 'Admin' : f.admin_edited_at ? 'Code, edited' : 'Code'}
                  </StatusPill>
                </div>
              </li>
            ))}
          </ul>
        </Container>
      </section>
    </>
  );
}
