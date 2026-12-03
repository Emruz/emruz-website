import Link from 'next/link';
import { Container, DetailHeader } from '@/components';
import { NOTICE_DAYS } from '@/lib/server/launch/core';
import { waitlistProduct } from '@/lib/server/waitlist';

export const metadata = { title: 'Thank you', robots: { index: false } };

/** After Stripe Checkout for a reservation or the beta offer (#114). The webhook does the work and sends the email. */
export default async function ThanksPage({ searchParams }: { searchParams: Promise<{ product?: string; beta?: string }> }) {
  const { product, beta } = await searchParams;
  const name = (await waitlistProduct(product ?? '').catch(() => null))?.name ?? 'the product';
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Thank you' }]}
        title={beta ? `${name} is yours for life` : "You're one of the founders"}
        summary={
          beta
            ? 'Thank you. Your beta licence key now works as a lifetime licence. A receipt is on its way by email.'
            : `Your place is reserved and nothing has been charged. We'll email you when ${name} is ready; your card is charged ${NOTICE_DAYS} days later, on release day. A confirmation is on its way.`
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
