import Link from 'next/link';
import { DetailHeader, Container } from '@/components';
import { confirmWaitlistUpdate } from '@/lib/server/waitlist';

export const metadata = { title: 'Waitlist', robots: { index: false } };

const FAILED = {
  invalid: 'The link is invalid or incomplete. Fill in the form again to request the change.',
  expired: 'The link has expired. Fill in the form again and we will send a new one.',
  replaced: 'This change was already made, or a newer request replaced it. Use the link in the latest email.',
} as const;

/** A confirmed member confirms changes to their entry (#125): nothing changes until they open this link. */
export default async function UpdatePage({ searchParams }: { searchParams: Promise<{ id?: string; sig?: string; t?: string }> }) {
  const { id, sig, t } = await searchParams;
  const r = await confirmWaitlistUpdate(id, sig, t);
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Waitlist' }]}
        title={r.ok ? 'Your changes are saved' : 'That link did not work'}
        summary={r.ok ? `Thanks. Your ${r.name} waiting list entry is updated.` : FAILED[r.reason]}
      />
      <section className="py-8">
        <Container>
          <Link href="/" className="text-primary font-semibold">Back to home →</Link>
        </Container>
      </section>
    </>
  );
}
