import Link from 'next/link';
import { Container, DetailHeader } from '@/components';
import { db } from '@/lib/server/db';
import { betaOfferOpen, betaWindowEnd, dollars, isProductKey } from '@/lib/server/launch/core';
import { getOffer } from '@/lib/server/launch/offer';
import { currentAccount } from '@/lib/server/session';
import { waitlistProduct } from '@/lib/server/waitlist';

export const metadata = { title: 'Beta tester offer', robots: { index: false } };

const ERR: Record<string, string> = {
  not_tester: "We couldn't find a beta licence for the email you're signed in with. Sign in with the email the licence was sent to.",
  not_open: 'The beta tester offer is not open.',
  no_price: 'Checkout is not available right now. Please try again later.',
  error: 'Something went wrong. Try again in a minute, or use the contact page if it keeps happening.',
};

/** Beta testers keep the product at the beta price, from release for the beta window (#114). */
export default async function BetaOfferPage({ searchParams }: { searchParams: Promise<{ product?: string; err?: string }> }) {
  const { product, err } = await searchParams;
  const p = isProductKey(product) ? await waitlistProduct(product) : null;
  const o = p ? await getOffer(p.key) : null;
  const account = await currentAccount();
  const open = !!o && betaOfferOpen(o);
  let isTester = false;
  if (account && p) {
    const [l] = await db()`select 1 from product_licences where product = ${p.key} and source in ('beta', 'beta_offer') and status = 'active'
      and (account_id = ${account.id} or lower(email) = ${account.email.toLowerCase()})`;
    isTester = !!l;
  }
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Beta tester offer' }]}
        title={p ? `Keep ${p.name}` : 'Beta tester offer'}
        summary={
          open && o
            ? `Thank you for testing. Keep ${p!.name} with a lifetime licence for ${dollars(o.beta_cents!)}, until ${betaWindowEnd(o.charge_at!, o.beta_window_days).toISOString().slice(0, 10)}. Your key stays the same.`
            : 'This offer is not open right now.'
        }
      />
      <section className="py-8">
        <Container>
          {err && ERR[err] && <p role="alert" className="mb-4 text-sm text-danger-strong">{ERR[err]}</p>}
          {open && p ? (
            account ? (
              isTester ? (
                <form action="/api/launch/beta" method="post">
                  <input type="hidden" name="product" value={p.key} />
                  <button type="submit" className="rounded-lg bg-primary px-4 py-2 font-semibold text-on-primary hover:bg-primary-hover">
                    Buy lifetime for {dollars(o!.beta_cents!)}
                  </button>
                </form>
              ) : (
                <p className="text-body">{ERR.not_tester}</p>
              )
            ) : (
              <Link href={`/signin?next=${encodeURIComponent(`/reserve/beta?product=${p.key}`)}`} className="text-primary font-semibold">
                Sign in with your beta email →
              </Link>
            )
          ) : (
            <Link href="/" className="text-primary font-semibold">Back to home →</Link>
          )}
        </Container>
      </section>
    </>
  );
}
