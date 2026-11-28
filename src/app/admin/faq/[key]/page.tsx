import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Container, DetailHeader } from '@/components';
import { renderMarkdown } from '@/lib/markdown';
import { entryVersions } from '@/lib/server/chat/admin';
import { faqHash } from '@/lib/server/chat/core';
import { toFaq, type KbEntry } from '@/lib/server/kb/core';
import { isAdmin, needsStepUp, requireAccount } from '@/lib/server/session';
import { danger, Notice, ReauthBanner } from '../../motiv/ui';
import { removeFaq } from '../actions';
import FaqForm from '../FaqForm';

export const metadata = { title: 'Edit entry', robots: { index: false } };

function Version({ title, entry }: { title: string; entry: KbEntry }) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{title}</p>
      <p className="mt-2 font-semibold text-gray-900">{entry.question}</p>
      <div className="mt-1 space-y-2 text-sm text-gray-700" dangerouslySetInnerHTML={{ __html: renderMarkdown(entry.answer) }} />
      <p className="mt-2 text-xs text-gray-500">{entry.audience.join(', ')} · {entry.products.join(', ')}{entry.source ? ` · ${entry.source}` : ''}</p>
    </div>
  );
}

// One knowledge base entry (#98): the draft is edited; the live version is shown beside it when they differ.
export default async function EditEntry({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const [{ key }, sp] = await Promise.all([params, searchParams]);
  const account = await requireAccount(`/admin/faq/${key}`);
  if (!isAdmin(account)) notFound();
  const { live, draft, current } = await entryVersions(key);
  const e = draft ?? live;
  if (!e) notFound();
  const locked = needsStepUp(account);
  const differs = !!live && !!draft && faqHash(toFaq(live)) !== faqHash(toFaq(draft));
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Knowledge base', href: '/admin/faq' }, { label: key }]}
        title={e.question}
        summary={!draft ? `Removed from the draft; still live in ${current}.` : !live ? 'New in the draft; not live yet.' : differs ? `Changed in the draft; ${current} has the live version.` : `Live in ${current}.`}
      />
      <section className="py-8">
        <Container>
          {locked && <ReauthBanner next={`/admin/faq/${key}`} />}
          <Notice msg={sp.msg} error={!!sp.err} />
          {differs && (
            <div className="mb-8 grid gap-4 md:grid-cols-2">
              <Version title={`Live (${current})`} entry={live!} />
              <Version title="Draft" entry={draft!} />
            </div>
          )}
          <FaqForm
            original={e.key}
            disabled={locked}
            initial={{
              key: e.key, question: e.question, answer: e.answer, audience: e.audience, products: e.products, source: e.source ?? '',
              tags: e.tags.join(', '), actions: e.actions.join(', '), featured: e.featured, sort: String(e.sort),
            }}
          />
          {draft && (
            <form action={removeFaq} className="mt-10 max-w-3xl border-t border-gray-200 pt-6">
              <input type="hidden" name="key" value={key} />
              <p className="mb-3 text-sm text-gray-600">Remove it from the draft. It stays live until you publish, and older versions keep it.</p>
              <button disabled={locked} className={danger}>Remove from draft</button>
            </form>
          )}
          <p className="mt-8 text-sm"><Link href="/admin/faq" className="text-blue-700 hover:underline">All entries</Link></p>
        </Container>
      </section>
    </>
  );
}
