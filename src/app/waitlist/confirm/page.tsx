import Link from 'next/link';
import { DetailHeader, Container } from '@/components';
import { confirmWaitlist } from '@/lib/server/waitlist';

export const metadata = { title: 'Waitlist confirmed', robots: { index: false } };

export default async function ConfirmPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const name = token ? await confirmWaitlist(token) : null;
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Waitlist' }]}
        title={name ? 'You are on the list' : 'That link did not work'}
        summary={
          name
            ? `Thanks. We will email you once when ${name} is available.`
            : 'The confirmation link is invalid or incomplete. Try joining again from the home page.'
        }
      />
      <section className="py-8">
        <Container>
          <Link href="/" className="text-primary font-semibold">Back to home →</Link>
        </Container>
      </section>
    </>
  );
}
