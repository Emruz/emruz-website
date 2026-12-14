import Link from 'next/link';
import { Container, DetailHeader } from '@/components';
import WaitlistForm from '@/components/WaitlistForm';
import { separateUsd, SUITE_USD, suiteFaq, suiteIncludes, suitePlans } from '@/content/suite';
import { dollars, NOTICE_DAYS } from '@/lib/server/launch/core';
import { publicOfferView } from '@/lib/server/public-data';
import { founderDay } from '@/lib/server/founder-core';
import { siteSettings } from '@/lib/server/settings';
import { SUITE_INCLUDES, SUITE_PRODUCT } from '@/lib/server/suite-core';
import { pageMetadata } from '@/lib/metadata';

export const metadata = pageMetadata({
  title: 'Emruz Suite: Motiv Pro, Motiv Brain and Kit Pass in one purchase',
  description: 'Emruz Suite: Motiv Pro, Motiv Brain and every Emruz kit in one purchase, for one person.',
  absolute: true,
});

export const dynamic = 'force-dynamic';

const RESERVE_ERRORS: Record<string, string> = {
  full: "All founder's places are taken. Join the waiting list below for launch news.",
  not_open: "The founder's offer isn't open. Join the waiting list below to hear about launch.",
  closed: "The founder's offer has closed. Join the waiting list below for launch news.",
  already: "You've already reserved a place with this email, so there's no need to reserve again.",
  limited: 'Too many tries. Please wait an hour and try again.',
  no_price: 'Reservations are paused for a moment. Please try again later.',
  error: 'Something went wrong. Try again in a minute, or use the contact page if it keeps happening.',
};

const NOTICES: Record<string, string> = {
  owned: 'You already have Emruz Suite on this account. Manage it from your account page.',
  unavailable: 'Checkout is unavailable right now. Please try again in a few minutes.',
  impersonating: 'Staff viewing as a customer cannot buy for them.',
};

export default async function SuitePage({ searchParams }: { searchParams: Promise<{ reserve?: string; notice?: string }> }) {
  const { reserve, notice } = await searchParams;
  const [view, settings] = await Promise.all([publicOfferView(SUITE_PRODUCT).catch(() => null), siteSettings()]);
  const onSale = settings.suiteSalesOpen;
  const o = view?.offer;
  const showFounder = view && (view.phase === 'open' || view.phase === 'closing');
  const expired = view ? view.expired : true;
  const faq = onSale ? suiteFaq.slice(1) : suiteFaq;

  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Emruz Suite' }]}
        title="Emruz Suite"
        summary={`${SUITE_INCLUDES}. Emruz's apps and kits for one person, in one purchase.`}
        primaryCta={onSale ? { label: 'See plans', href: '#plans' } : { label: 'Join the waiting list', href: '#join' }}
        secondaryCta={!onSale && showFounder && view.phase === 'open' && !expired ? { label: "See the founder's offer", href: '#founder' } : undefined}
        sections={[
          { label: "What's included", href: '#included' },
          { label: 'Pricing', href: onSale ? '#plans' : '#founder' },
          { label: 'Questions', href: '#faq' },
        ]}
      />

      <section id="included" className="scroll-mt-20 py-12 md:py-16">
        <Container>
          <h2 className="text-2xl font-bold text-heading md:text-3xl">What&apos;s included</h2>
          <ul className="mt-6 grid gap-4 md:grid-cols-3">
            {suiteIncludes.map((i) => (
              <li key={i.title} className="rounded-xl border border-line bg-page p-5">
                <h3 className="font-semibold text-heading">{i.title}</h3>
                <p className="mt-2 text-sm text-body">{i.text}</p>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-body">
            Per person. One subscription ID for Motiv Pro and Motiv Brain, and the kits on the Emruz account you buy with.
            Read more about <Link href="/motiv" className="font-semibold text-primary">Motiv</Link>, <Link href="/motiv/brain" className="font-semibold text-primary">Motiv Brain</Link> and{' '}
            <Link href="/kits" className="font-semibold text-primary">the kits</Link>.
          </p>
        </Container>
      </section>

      <section id="plans" className="scroll-mt-20 border-y border-line bg-surface py-12 md:py-16">
        <Container>
          <h2 id="founder" className="scroll-mt-20 text-2xl font-bold text-heading md:text-3xl">Pricing</h2>
          <p className="mt-2 text-body">
            ${SUITE_USD.monthly} a month or ${SUITE_USD.annual} a year, from Motiv Brain&apos;s release. Bought separately, the same three cost ${separateUsd.monthly} a
            month or ${separateUsd.annual} a year. Prices in USD; sales tax is added where it applies.
          </p>
          {notice && Object.hasOwn(NOTICES, notice) && <p role="status" className="mt-4 text-sm font-semibold text-warning-strong">{NOTICES[notice]}</p>}
          {reserve && Object.hasOwn(RESERVE_ERRORS, reserve) && <p role="alert" className="mt-4 text-sm text-danger-strong">{RESERVE_ERRORS[reserve]}</p>}
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {onSale &&
              suitePlans.map((p) => (
                <div key={p.plan} className="rounded-xl border border-line bg-page p-6">
                  <h3 className="text-xl font-bold text-heading">{p.name}</h3>
                  <p className="mt-3">
                    <span className="text-4xl font-bold text-heading">{p.price}</span> <span className="text-muted">{p.period}</span>
                  </p>
                  <p className="mt-2 text-sm text-body">{p.note}</p>
                  <form action="/api/suite/checkout" method="post" className="mt-5">
                    <input type="hidden" name="plan" value={p.plan} />
                    <button className="w-full rounded-lg bg-primary px-5 py-2.5 font-semibold text-on-primary hover:bg-primary-hover">
                      Subscribe {p.plan === 'monthly' ? 'monthly' : 'yearly'}
                    </button>
                  </form>
                </div>
              ))}
            {showFounder && o && (
              <div className="rounded-xl border-2 border-primary bg-page p-6">
                <h3 className="text-xl font-bold text-heading">Founder&apos;s lifetime</h3>
                <p className="mt-3">
                  <span className="text-4xl font-bold text-heading">{dollars(o.founder_cents)}</span> <span className="text-muted">once</span>
                </p>
                {view.phase === 'open' ? (
                  <>
                    <p className="mt-2 text-sm text-body">
                      ${separateUsd.lifetime} as three separate founder lifetimes.{' '}
                      {expired
                        ? 'The founder offer has closed.'
                        : `${view.left} of ${view.terms.places} places left, until ${founderDay(view.terms.until)}.`}
                    </p>
                    <p className="mt-2 text-sm text-body">
                      Reserve with a card today and pay nothing until Motiv Brain is released. We email you when it&apos;s ready and charge your card{' '}
                      {NOTICE_DAYS} days later. The price is locked, and you can cancel at no cost any time before the charge.
                    </p>
                    {expired ? null : view.left > 0 ? (
                      <form action="/api/launch/reserve" method="post" className="mt-5">
                        <input type="hidden" name="product" value={SUITE_PRODUCT} />
                        <button className="w-full rounded-lg bg-primary px-5 py-2.5 font-semibold text-on-primary hover:bg-primary-hover">Reserve my place</button>
                      </form>
                    ) : (
                      <p className="mt-5 font-semibold text-heading">All places are taken. <a href="#join" className="text-primary underline">Join the waiting list below.</a></p>
                    )}
                  </>
                ) : (
                  <p className="mt-2 text-sm text-body">The founder&apos;s offer is closed.</p>
                )}
              </div>
            )}
          </div>
          {!onSale && !showFounder && (
            <p className="mt-6 text-body">
              Not on sale yet. <a href="#join" className="font-semibold text-primary underline">Join the waiting list</a> to hear when it is.
            </p>
          )}
          <p className="mt-6 text-sm text-body">
            See the <Link href="/terms#suite" className="font-semibold text-primary">Emruz Suite terms</Link> for renewals, refunds and the founder lifetime.
          </p>
        </Container>
      </section>

      {!onSale && (
        <section id="join" className="scroll-mt-20 py-12 md:py-16">
          <Container>
            <div className="max-w-xl">
              <h2 className="text-2xl font-bold text-heading md:text-3xl">Join the waiting list</h2>
              <p className="mt-2 text-body">News when Emruz Suite goes on sale. Leave any time.</p>
              <WaitlistForm product={SUITE_PRODUCT} productName="Emruz Suite" source="/suite" />
            </div>
          </Container>
        </section>
      )}

      <section id="faq" className="scroll-mt-20 border-t border-line bg-surface py-12 md:py-16">
        <Container>
          <h2 className="text-2xl font-bold text-heading md:text-3xl">Questions</h2>
          <dl className="mt-6 max-w-3xl space-y-6">
            {faq.map((f) => (
              <div key={f.q}>
                <dt className="font-semibold text-heading">{f.q}</dt>
                <dd className="mt-1 text-body">{f.a}</dd>
              </div>
            ))}
          </dl>
        </Container>
      </section>
    </>
  );
}
