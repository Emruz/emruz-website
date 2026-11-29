import { notFound } from 'next/navigation';
import { Container, DetailHeader } from '@/components';
import { isAdmin, needsStepUp, requireAccount } from '@/lib/server/session';
import { ReauthBanner } from '../../motiv/ui';
import ImportForm from './ImportForm';

export const metadata = { title: 'Import entries', robots: { index: false } };

export default async function ImportFaqs() {
  const account = await requireAccount('/admin/faq/import');
  if (!isAdmin(account)) notFound();
  const locked = needsStepUp(account);
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Knowledge base', href: '/admin/faq' }, { label: 'Import' }]}
        title="Import entries"
        summary="Load a Markdown export into the emruz-kb draft. Entries are matched by key; publish a version to make them live."
      />
      <section className="py-8">
        <Container>
          {locked && <ReauthBanner next="/admin/faq/import" />}
          <ImportForm disabled={locked} />
        </Container>
      </section>
    </>
  );
}
