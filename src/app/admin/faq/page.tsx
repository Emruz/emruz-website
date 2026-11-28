import Link from 'next/link';
import { notFound } from 'next/navigation';
import LiveSearch from '@/components/LiveSearch';
import { Container, DetailHeader } from '@/components';
import { renderMarkdown } from '@/lib/markdown';
import { kbStatus, pagesStatus } from '@/lib/server/chat/admin';
import { DRAFT } from '@/lib/server/kb/core';
import { entriesOf } from '@/lib/server/kb/store';
import { fmtDate } from '@/lib/server/queries';
import { isAdmin, needsStepUp, requireAccount } from '@/lib/server/session';
import { btn, Notice, ReauthBanner, StatusPill } from '../motiv/ui';
import { publishVersion, refreshKb } from './actions';
import TryBox from './TryBox';

export const metadata = { title: 'Knowledge base', robots: { index: false } };

// Knowledge base (#97, #98): entries live in Emruz/emruz-kb. Edits go to its drafts branch; Publish makes a version.
export default async function KbAdmin({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string }> }) {
  const sp = await searchParams;
  const account = await requireAccount('/admin/faq');
  if (!isAdmin(account)) notFound();
  const locked = needsStepUp(account);
  const [s, pages] = await Promise.all([kbStatus(), pagesStatus()]);
  const shown = s.draft ? DRAFT : s.current;
  const entries = shown ? await entriesOf(shown) : [];
  const p = s.pending;
  const pendingCount = p.added.length + p.changed.length + p.removed.length + (p.synonyms ? 1 : 0);
  const mark = (key: string) => (p.added.includes(key) ? 'New in draft' : p.changed.includes(key) ? 'Changed in draft' : null);
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Admin', href: '/admin/motiv' }, { label: 'Knowledge base' }]}
        title="Knowledge base"
        summary="What the Questions chat, Motiv and Motiv Brain answer from. Edits are saved to the emruz-kb draft; publishing makes a signed version."
      />
      <section className="py-8">
        <Container className="space-y-8">
          {locked && <ReauthBanner next="/admin/faq" />}
          <Notice msg={sp.msg} error={!!sp.err} />
          {!s.configured && (
            <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              KB_TOKEN is not set here, so entries can be read but not changed or published. See docs/kb-api.md.
            </p>
          )}
          {s.error && <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">GitHub: {s.error}</p>}

          <div className="rounded-xl border border-gray-200 p-5">
            <p className="text-sm text-gray-700">
              Live: <strong>{s.current ?? 'nothing published yet'}</strong>
              {s.versions.length > 0 && <> · <Link href="/admin/faq/versions" className="text-blue-700 hover:underline">{s.versions.length} versions</Link></>}
              {' '}· Pages indexed: {pages.pages}{pages.pagesAt && ` (last ${fmtDate(pages.pagesAt)})`}
            </p>
            <p className="mt-2 text-sm text-gray-700">
              {pendingCount === 0 ? (
                'The draft matches the live version.'
              ) : (
                <>
                  Draft changes waiting: {p.added.length > 0 && <>{p.added.length} new </>}
                  {p.changed.length > 0 && <>{p.changed.length} changed </>}
                  {p.removed.length > 0 && <>{p.removed.length} removed ({p.removed.join(', ')}) </>}
                  {p.synonyms && <>synonyms changed</>}
                </>
              )}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <form action={publishVersion}>
                <button disabled={locked || !s.configured || (pendingCount === 0 && (s.aheadBy ?? 0) === 0 && !!s.current)} className="px-3 py-2 rounded-md text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50">
                  Publish version
                </button>
              </form>
              <form action={refreshKb}>
                <button disabled={locked || !s.configured} className={btn}>Check emruz-kb</button>
              </form>
              <Link href="/admin/faq/new" className={btn}>New entry</Link>
              <Link href="/admin/faq/review" className={btn}>Review questions</Link>
              <Link href="/admin/faq/synonyms" className={btn}>Synonyms</Link>
              <a href="/admin/faq/export" download className={btn}>Export Markdown</a>
              <Link href="/admin/faq/import" className={btn}>Import Markdown</Link>
            </div>
          </div>

          <TryBox />

          <div>
            <h2 className="mb-1 text-xl font-bold text-gray-900">Entries {shown === DRAFT ? 'in the draft' : shown ? `in ${shown}` : ''}</h2>
            {s.draft?.problems && s.draft.problems.length > 0 && (
              <div role="alert" className="my-3 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">
                <p className="font-semibold">Some files in the draft were skipped:</p>
                <ul className="mt-1 list-disc pl-5">{s.draft.problems.map((x) => <li key={x}>{x}</li>)}</ul>
              </div>
            )}
            <LiveSearch placeholder="Search entries" className="max-w-xl my-4" />
            <ul data-search-list className="divide-y divide-gray-200 rounded-xl border border-gray-200">
              {entries.length === 0 && <li data-search-skip className="p-4 text-sm text-gray-600">No entries yet.</li>}
              {entries.map((e) => (
                <li key={e.key} className="flex flex-wrap items-start justify-between gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <Link href={`/admin/faq/${e.key}`} className="font-semibold text-blue-700 hover:underline">{e.question}</Link>
                    {/* The answer as the chat shows it, so it can be read without opening the entry; sanitized by renderMarkdown */}
                    <div className="mt-1 max-w-3xl space-y-1 text-sm text-gray-700 [&_a]:text-blue-700 [&_a]:underline" dangerouslySetInnerHTML={{ __html: renderMarkdown(e.answer) }} />
                    <p className="mt-1 text-xs text-gray-500 font-mono">{e.key} · {e.audience.join(', ')} · {e.products.join(', ')}{e.source ? ` · ${e.source}` : ''}</p>
                  </div>
                  <div className="flex flex-wrap gap-2" data-search-ignore>
                    {mark(e.key) && <StatusPill tone="warn">{mark(e.key)}</StatusPill>}
                    {e.featured && <StatusPill tone="info">Offered first</StatusPill>}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </Container>
      </section>
    </>
  );
}
