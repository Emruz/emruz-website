import Link from 'next/link';
import { DetailHeader, Container } from '@/components';
import { confirmWaitlist } from '@/lib/server/waitlist';

export const metadata = { title: 'Waitlist', robots: { index: false } };

const FAILED = {
  invalid: 'The confirmation link is invalid or incomplete. Try joining again from the home page.',
  expired: 'The confirmation link has expired. Join again from the home page and we will send a new one.',
  left: 'You left this list after this link was sent, so it no longer adds you. Join again from the home page to come back.',
} as const;

export default async function ConfirmPage({ searchParams }: { searchParams: Promise<{ id?: string; sig?: string; t?: string }> }) {
  const { id, sig, t } = await searchParams;
  const r = await confirmWaitlist(id, sig, t);
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Waitlist' }]}
        title={r.ok ? 'You are on the list' : 'That link did not work'}
        summary={r.ok ? `Thanks. We will email you once when ${r.name} is available.` : FAILED[r.reason]}
      />
      <section className="py-8">
        <Container>
          <Link href="/" className="text-primary font-semibold">Back to home →</Link>
        </Container>
      </section>
    </>
  );
}
