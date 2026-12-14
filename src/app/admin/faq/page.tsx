import Link from 'next/link';
import { ASSISTANT_NAME } from '@/lib/brand';
import { notFound } from 'next/navigation';
import LiveSearch from '@/components/LiveSearch';
import { Container, DetailHeader } from '@/components';
import { renderMarkdown } from '@/lib/markdown';
import { kbStatus, pagesStatus, DRAFT, entriesOf } from '@/modules/chat';
import { fmtDate } from '@/lib/server/queries';
import { isAdmin, needsStepUp, requireAccount } from '@/lib/server/session';
import { btn, Notice, ReauthBanner, StatusPill } from '../motiv/ui';
import { refreshKb } from './actions';
import PublishButton from './PublishButton';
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
        summary={`What the ${ASSISTANT_NAME} chat, Motiv and Motiv Brain answer from. Edits are saved to the emruz-kb draft; publishing makes a signed version.`}
      />
      <section className="py-8">
        <Container className="space-y-8">
          {locked && <ReauthBanner next="/admin/faq" />}
          <Notice msg={sp.msg} error={!!sp.err} />
          {!s.configured && (
            <p role="alert" className="rounded-lg border border-warning-line bg-warning-surface p-3 text-sm text-warning-strong">
              KB_TOKEN is not set here, so entries can be read but not changed or published. See docs/kb-api.md.
            </p>
          )}
          {(s.aheadBy ?? 0) > 0 && (s.behindBy ?? 0) > 0 && (
            <p role="alert" className="rounded-lg border border-warning-line bg-warning-surface p-3 text-sm text-warning-strong">
              The draft is behind main and has its own changes. Publish or merge them first.
            </p>
          )}
          {s.error && <p role="alert" className="rounded-lg border border-danger-line bg-danger-surface p-3 text-sm text-danger-strong">GitHub: {s.error}</p>}

          <div className="rounded-xl border border-line p-5">
            <p className="text-sm text-body">
              Live: <strong>{s.current ?? 'nothing published yet'}</strong>
              {s.versions.length > 0 && <> · <Link href="/admin/faq/versions" className="text-primary hover:underline">{s.versions.length} versions</Link></>}
              {' '}· Pages indexed: {pages.pages}{pages.pagesAt && ` (last ${fmtDate(pages.pagesAt)})`}
            </p>
            <p className="mt-2 text-sm text-body">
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
              <PublishButton disabled={locked || !s.configured || (pendingCount === 0 && (s.aheadBy ?? 0) === 0 && !!s.current)} />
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
            <h2 className="mb-1 text-xl font-bold text-heading">Entries {shown === DRAFT ? 'in the draft' : shown ? `in ${shown}` : ''}</h2>
            {s.draft?.problems && s.draft.problems.length > 0 && (
              <div role="alert" className="my-3 rounded-lg border border-danger-line bg-danger-surface p-3 text-sm text-danger-strong">
                <p className="font-semibold">Some files in the draft were skipped:</p>
                <ul className="mt-1 list-disc pl-5">{s.draft.problems.map((x) => <li key={x}>{x}</li>)}</ul>
              </div>
            )}
            <LiveSearch placeholder="Search entries" className="max-w-xl my-4" />
            <ul data-search-list className="divide-y divide-line rounded-xl border border-line">
              {entries.length === 0 && <li data-search-skip className="p-4 text-sm text-body">No entries yet.</li>}
              {entries.map((e) => (
                <li key={e.key} className="flex flex-wrap items-start justify-between gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <Link href={`/admin/faq/${e.key}`} className="font-semibold text-primary hover:underline">{e.question}</Link>
                    {/* The answer as the chat shows it, so it can be read without opening the entry; sanitized by renderMarkdown */}
                    <div className="mt-1 max-w-3xl space-y-1 text-sm text-body [&_a]:text-primary [&_a]:underline" dangerouslySetInnerHTML={{ __html: renderMarkdown(e.answer) }} />
                    <p className="mt-1 text-xs text-muted font-mono">{e.key} · {e.audience.join(', ')} · {e.products.join(', ')}{e.source ? ` · ${e.source}` : ''}</p>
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
