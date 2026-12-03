import Link from 'next/link';
import { DetailHeader, Container } from '@/components';
import { leaveWaitlist } from '@/lib/server/waitlist';

export const metadata = { title: 'Waitlist', robots: { index: false } };

export default async function LeavePage({ searchParams }: { searchParams: Promise<{ id?: string; sig?: string }> }) {
  const { id, sig } = await searchParams;
  const name = await leaveWaitlist(id, sig);
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Waitlist' }]}
        title={name ? 'You have left the list' : 'That link did not work'}
        summary={name ? `You will not get the ${name} launch email.` : 'The link is invalid or incomplete. Contact us and we will remove you.'}
      />
      <section className="py-8">
        <Container>
          <Link href={name ? '/' : '/contact'} className="text-primary font-semibold">
            {name ? 'Back to home →' : 'Contact us →'}
          </Link>
        </Container>
      </section>
    </>
  );
}
