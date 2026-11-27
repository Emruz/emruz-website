import { notFound } from 'next/navigation';
import { Container, DetailHeader } from '@/components';
import { isAdmin, needsStepUp, requireAccount } from '@/lib/server/session';
import { ReauthBanner } from '../../motiv/ui';
import FaqForm from '../FaqForm';

export const metadata = { title: 'New FAQ', robots: { index: false } };

/** A key from a question: lowercase words joined by dashes. */
const keyFrom = (q: string) => q.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');

// New FAQ (#97). "Answer this" on the review page opens it with the question filled in.
export default async function NewFaq({ searchParams }: { searchParams: Promise<{ q?: string; done?: string }> }) {
  const sp = await searchParams;
  const account = await requireAccount('/admin/faq/new');
  if (!isAdmin(account)) notFound();
  const q = (sp.q ?? '').slice(0, 300);
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Chat FAQs', href: '/admin/faq' }, { label: 'New FAQ' }]}
        title="New FAQ"
        summary="The bot can answer from it as soon as you save."
      />
      <section className="py-8">
        <Container>
          {needsStepUp(account) && <ReauthBanner next="/admin/faq/new" />}
          <FaqForm
            original={null}
            done={sp.done?.slice(0, 300)}
            disabled={needsStepUp(account)}
            initial={{ key: keyFrom(q), question: q, answer: '', audience: ['public'], source: '', tags: '', actions: '', featured: false, sort: '100' }}
          />
        </Container>
      </section>
    </>
  );
}
