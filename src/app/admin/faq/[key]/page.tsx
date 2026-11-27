import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Container, DetailHeader } from '@/components';
import { renderMarkdown } from '@/lib/markdown';
import { REMOVED, type Faq } from '@/lib/server/chat/core';
import { getFaq } from '@/lib/server/chat/admin';
import { fmtDate } from '@/lib/server/queries';
import { isAdmin, needsStepUp, requireAccount } from '@/lib/server/session';
import { btn, danger, Notice, ReauthBanner } from '../../motiv/ui';
import { resolveFaqConflict, retireFaq } from '../actions';
import FaqForm from '../FaqForm';

export const metadata = { title: 'Edit FAQ', robots: { index: false } };

function Version({ title, faq }: { title: string; faq: Pick<Faq, 'question' | 'answer' | 'audience' | 'source'> }) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{title}</p>
      <p className="mt-2 font-semibold text-gray-900">{faq.question}</p>
      <div className="mt-1 space-y-2 text-sm text-gray-700" dangerouslySetInnerHTML={{ __html: renderMarkdown(faq.answer) }} />
      <p className="mt-2 text-xs text-gray-500">{faq.audience.join(', ')}{faq.source ? ` · ${faq.source}` : ''}</p>
    </div>
  );
}

export default async function EditFaq({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const [{ key }, sp] = await Promise.all([params, searchParams]);
  const account = await requireAccount(`/admin/faq/${key}`);
  if (!isAdmin(account)) notFound();
  const f = await getFaq(key);
  if (!f) notFound();
  const locked = needsStepUp(account);
  const live: Pick<Faq, 'question' | 'answer' | 'audience' | 'source'> = { question: f.question, answer: f.answer, audience: f.audience, source: f.source_path };
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Chat FAQs', href: '/admin/faq' }, { label: f.key }]}
        title={f.question}
        summary={`${f.origin === 'admin' ? 'Added by an admin' : f.admin_edited_at ? 'From code, edited by an admin' : 'From code'}${f.admin_edited_at ? ` · last edited ${fmtDate(f.admin_edited_at)}${f.admin_edited_by ? ` by ${f.admin_edited_by.replace(/^admin:/, '')}` : ''}` : ''}${f.retired_at ? ' · retired' : ''}`}
      />
      <section className="py-8">
        <Container>
          {locked && <ReauthBanner next={`/admin/faq/${f.key}`} />}
          <Notice msg={sp.msg} error={!!sp.err} />
          {f.pending_hash && (
            <div className="mb-8 rounded-xl border border-amber-300 bg-amber-50 p-5">
              <h2 className="text-lg font-bold text-amber-900">
                {f.pending_hash === REMOVED ? 'The code file for this FAQ was removed' : 'The code version changed since your edit'}
              </h2>
              <p className="mt-1 text-sm text-amber-900">Your version stays live until you choose.</p>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <Version title="Live (your version)" faq={live} />
                {f.pending_code ? <Version title="Code version" faq={f.pending_code} /> : <p className="rounded-lg border border-gray-200 bg-white p-4 text-sm text-gray-700">No code version: the file was deleted. Using it retires this FAQ.</p>}
              </div>
              <form action={resolveFaqConflict} className="mt-4 flex flex-wrap gap-2">
                <input type="hidden" name="key" value={f.key} />
                <fieldset disabled={locked} className="flex flex-wrap gap-2">
                  <button name="keep" value="admin" className={btn}>Keep my version</button>
                  <button name="keep" value="code" className={btn}>{f.pending_hash === REMOVED ? 'Retire it' : 'Use the code version'}</button>
                </fieldset>
              </form>
            </div>
          )}
          <FaqForm
            original={f.key}
            disabled={locked}
            initial={{
              key: f.key, question: f.question, answer: f.answer, audience: f.audience, source: f.source_path ?? '',
              tags: f.tags.join(', '), actions: f.actions.join(', '), featured: f.featured, sort: String(f.sort),
            }}
          />
          <form action={retireFaq} className="mt-10 max-w-3xl border-t border-gray-200 pt-6">
            <input type="hidden" name="key" value={f.key} />
            <input type="hidden" name="retire" value={f.retired_at ? '0' : '1'} />
            <p className="mb-3 text-sm text-gray-600">
              {f.retired_at ? 'Retired FAQs are kept but never used to answer.' : 'Retire it to stop the bot using it. You can restore it later.'}
            </p>
            <button disabled={locked} className={f.retired_at ? btn : danger}>{f.retired_at ? 'Restore' : 'Retire'}</button>
          </form>
          <p className="mt-8 text-sm"><Link href="/admin/faq" className="text-blue-700 hover:underline">All FAQs</Link></p>
        </Container>
      </section>
    </>
  );
}
