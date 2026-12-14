import Link from 'next/link';
import { Container, DetailHeader } from '@/components';
import {
  OVERVIEW_STATUS_LABEL,
  overviewProducts,
  overviewStatus,
  WORKBENCH_CONTACT_HREF,
  type OverviewStatus,
} from '@/content/products';
import { publicOfferView } from '@/lib/server/public-data';
import { siteSettings } from '@/lib/server/settings';
import { SUITE_PRODUCT } from '@/lib/server/suite-core';
import { pageMetadata } from '@/lib/metadata';
import type { OfferView } from '@/lib/server/launch/offer';

export const metadata = pageMetadata({
  title: 'Emruz products',
  description: 'Every Emruz product: Motiv, Motiv Brain, Emruz kits, Emruz Suite and Partner Workbench, with what each does and whether you can get it now.',
  absolute: true,
});

// Statuses follow the founder offers and the Suite sales setting (snapshots, not Postgres per view)
export const dynamic = 'force-dynamic';

const BRAIN_PRODUCT = 'motiv-brain';

/** Same rule as the product pages' "See the founder's offer": open, not past its last day, places left. */
const founderOpen = (v: OfferView | null) => !!v && v.phase === 'open' && !v.expired && v.left > 0;

const BADGE: Record<OverviewStatus, string> = {
  available: 'bg-primary text-on-primary',
  founder: 'bg-surface-tint text-primary',
  'not-released': 'bg-surface text-heading border border-line',
};

export default async function ProductsPage() {
  const [brain, suite, settings] = await Promise.all([
    publicOfferView(BRAIN_PRODUCT).catch(() => null),
    publicOfferView(SUITE_PRODUCT).catch(() => null),
    siteSettings(),
  ]);
  const state = {
    suiteOnSale: settings.suiteSalesOpen,
    brainFounderOpen: founderOpen(brain),
    suiteFounderOpen: founderOpen(suite),
  };

  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Products' }]}
        title="Products"
        summary="Emruz's own products: what each one does, who it's for and whether you can get it now."
      />

      <section aria-labelledby="products-heading" className="py-12 md:py-16">
        <Container>
          <h2 id="products-heading" className="sr-only">
            All products
          </h2>
          <ul className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {overviewProducts.map((p) => {
              const status = overviewStatus(p.slug, state);
              return (
                <li key={p.slug} id={`product-${p.slug}`} className="flex flex-col rounded-xl border border-line bg-page p-6">
                  <div className="flex flex-wrap items-center gap-3">
                    <h3 className="text-xl font-bold text-heading">{p.name}</h3>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${BADGE[status]}`}>
                      {OVERVIEW_STATUS_LABEL[status]}
                    </span>
                  </div>
                  <p className="mt-2 text-body">{p.value}</p>
                  <p className="mt-2 text-sm text-muted">{p.audience}</p>
                  {p.note && <p className="mt-2 text-sm text-muted">{p.note}</p>}
                  {status === 'available' && p.price && <p className="mt-3 text-sm font-medium text-heading">{p.price}</p>}
                  <div className="mt-auto flex flex-col gap-1 pt-4">
                    <Link href={p.href} className="inline-flex min-h-11 items-center font-semibold text-primary hover:text-primary-hover">
                      {p.linkLabel} <span aria-hidden="true">&nbsp;→</span>
                    </Link>
                    {status === 'founder' && p.reserveHref && (
                      <>
                        <Link
                          href={p.reserveHref}
                          className="inline-flex min-h-11 items-center font-semibold text-primary hover:text-primary-hover"
                        >
                          Reserve a founder&apos;s place <span aria-hidden="true">&nbsp;→</span>
                        </Link>
                        <p className="text-sm text-muted">Nothing is charged until Motiv Brain is released.</p>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Container>
      </section>

      <section id="workbench" aria-labelledby="workbench-heading" className="scroll-mt-20 border-t border-line bg-surface py-12 md:py-16">
        <Container>
          <div className="max-w-3xl">
            <h2 id="workbench-heading" className="text-2xl md:text-3xl font-bold text-heading">
              Partner Workbench
            </h2>
            <p className="mt-4 text-body">
              For security consultants and service providers who run assessments for their clients. Plan the assessment,
              collect answers and evidence, score maturity against NIST CSF 2.0, and produce the report in one place.
            </p>
            <p className="mt-4 font-semibold text-heading">Not released yet.</p>
            <p className="mt-4">
              <Link
                href={WORKBENCH_CONTACT_HREF}
                className="inline-flex min-h-11 items-center font-semibold text-primary hover:text-primary-hover"
              >
                Run assessments for clients? Tell us what you need <span aria-hidden="true">&nbsp;→</span>
              </Link>
            </p>
          </div>
        </Container>
      </section>
    </>
  );
}
