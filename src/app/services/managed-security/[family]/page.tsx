import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DetailHeader, Container, CTABanner } from '@/components';
import PackagePortfolio from '@/components/PackagePortfolio';
import ServicesGlossary from '@/components/ServicesGlossary';
import { Check } from 'lucide-react';
import {
  addOnLineByPath,
  addOnLines,
  addOns,
  capabilities,
  displayCode,
  families,
  familyByPath,
  familyCapabilities,
  packages,
  managedSecurityHref,
  MANAGED_SECURITY_COMPARE,
  POWERED_BY,
} from '@/content/packages';

export function generateStaticParams() {
  return [...families.map((f) => ({ family: f.path })), ...addOnLines.map((l) => ({ family: l.path }))];
}

export async function generateMetadata({ params }: { params: Promise<{ family: string }> }) {
  const path = (await params).family;
  const f = familyByPath(path) ?? addOnLineByPath(path);
  if (!f) return {};
  return { title: `${f.label}: ${f.name}`, description: f.summary };
}

export default async function FamilyPage({ params }: { params: Promise<{ family: string }> }) {
  const path = (await params).family;
  const line = addOnLineByPath(path);
  if (line) return <AddOnPage path={path} />;
  const f = familyByPath(path);
  if (!f) notFound();

  const tiers = packages.filter((p) => p.family === f.slug);
  const all = familyCapabilities(f.slug);
  const idx = families.indexOf(f);
  const prev = families[idx - 1];
  const next = families[idx + 1];

  return (
    <>
      <DetailHeader
        breadcrumbs={[
          { label: 'Home', href: '/' },
          { label: 'Services', href: '/services' },
          { label: 'Managed Security', href: MANAGED_SECURITY_COMPARE },
          { label: f.label },
        ]}
        title={`${f.label}: ${f.name}`}
        summary={f.summary}
        primaryCta={{ label: `Discuss ${f.label}`, href: `/contact?topic=${encodeURIComponent(f.label)}` }}
        secondaryCta={{ label: 'Compare all', href: MANAGED_SECURITY_COMPARE }}
        sections={[
          { label: tiers.length > 1 ? 'Editions' : 'Package', href: '#tiers' },
          { label: "What's included", href: '#included' },
        ]}
      />
      <Container>
        <p className="-mt-3 pb-3 text-xs text-muted">{POWERED_BY}</p>
      </Container>

      <section id="tiers" className="py-10 md:py-12 bg-surface border-y border-line scroll-mt-20">
        <Container>
          <div className="mb-6">
            <p className="text-sm font-semibold text-primary">{f.tagline}</p>
            <p className="text-body mt-1">
              <strong className="text-heading">Best for:</strong> {f.bestFor}
            </p>
          </div>
          <PackagePortfolio family={f.slug} />
        </Container>
      </section>

      <section id="included" className="py-12 md:py-16 scroll-mt-20">
        <Container>
          <h2 className="text-2xl md:text-3xl font-bold text-heading mb-2">What&apos;s included</h2>
          <p className="text-body mb-8">
            {tiers.length > 1
              ? `Every capability across the ${f.label} editions. Each card above shows which edition includes what.`
              : `Everything in ${displayCode(tiers[0].code)}.`}
          </p>
          <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-5">
            {all.map((c) => (
              <div key={c} className="flex gap-4">
                <dt className="w-20 flex-shrink-0">
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full border bg-surface text-body border-line">{c}</span>
                </dt>
                <dd>
                  <p className="font-semibold text-heading">{capabilities[c].name}</p>
                  <p className="text-sm text-body">{capabilities[c].description}</p>
                </dd>
              </div>
            ))}
          </dl>
          <ServicesGlossary />

          <nav aria-label="Other managed security services" className="mt-12 flex flex-wrap justify-between gap-4 border-t border-line pt-6">
            {prev ? (
              <Link href={managedSecurityHref(prev.path)} className="text-primary font-semibold hover:text-primary-hover">
                ← {prev.label}: {prev.name}
              </Link>
            ) : (
              <span />
            )}
            {next && (
              <Link href={managedSecurityHref(next.path)} className="text-primary font-semibold hover:text-primary-hover">
                {next.label}: {next.name} →
              </Link>
            )}
          </nav>
        </Container>
      </section>

      <CTABanner
        heading={`Is ${f.label} the right fit?`}
        description="A short assessment shows where you are today and which edition closes the gaps that matter."
        primaryCta={{ label: 'Schedule an assessment', href: `/contact?topic=${encodeURIComponent(`${f.label} Assessment`)}` }}
        secondaryCta={{ label: 'Get in touch', href: '/contact' }}
      />
    </>
  );
}

/** Page for an individual service line (SPM, ZTI, ZTNA, PSA, DRM, DSB). */
function AddOnPage({ path }: { path: string }) {
  const l = addOnLineByPath(path)!;
  const items = addOns.filter((a) => a.family === l.slug);
  const idx = addOnLines.indexOf(l);
  const prev = addOnLines[idx - 1];
  const next = addOnLines[idx + 1];
  const single = l.columns.length === 1;

  return (
    <>
      <DetailHeader
        breadcrumbs={[
          { label: 'Home', href: '/' },
          { label: 'Services', href: '/services' },
          { label: 'Managed Security', href: MANAGED_SECURITY_COMPARE },
          { label: l.label },
        ]}
        title={`${l.label}: ${l.name}`}
        summary={l.summary}
        primaryCta={{ label: `Discuss ${l.label}`, href: `/contact?topic=${encodeURIComponent(l.label)}` }}
        secondaryCta={{ label: 'Compare managed security', href: MANAGED_SECURITY_COMPARE }}
        sections={[
          { label: 'Overview', href: '#overview' },
          { label: "What's included", href: '#included' },
        ]}
      />
      <Container>
        <p className="-mt-3 pb-3 text-xs text-muted">{POWERED_BY}</p>
      </Container>

      <section id="overview" className="py-10 md:py-12 bg-surface border-y border-line scroll-mt-20">
        <Container>
          <div className="mb-6">
            <p className="text-sm font-semibold text-primary">{l.tagline}</p>
            <p className="text-body mt-1">
              <strong className="text-heading">Best for:</strong> {l.bestFor}
            </p>
            <p className="text-body mt-1">
              <strong className="text-heading">Works with:</strong> any EDR, MDR, XDR or ΔDR edition, or on its own.
            </p>
          </div>
          <div className={`grid gap-6 ${items.length > 1 ? 'md:grid-cols-2' : 'md:grid-cols-2 lg:grid-cols-3'}`}>
            {items.map((a) => (
              <div key={a.code} className="bg-dark text-on-dark rounded-xl p-6 flex flex-col">
                <p className="text-xs font-semibold uppercase tracking-widest text-on-dark-muted">Individual service</p>
                <h2 className="text-2xl font-bold mt-1">{a.code}</h2>
                <p className="text-on-dark font-semibold">{a.name}</p>
                <p className="text-sm text-on-dark mt-2">{a.summary}</p>
                <ul className="mt-4 space-y-1.5 text-sm">
                  {a.features.map((x) => (
                    <li key={x} className="flex gap-2">
                      <Check className="w-4 h-4 text-success flex-shrink-0 mt-0.5" aria-hidden />
                      {x}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <div className="bg-page border border-line rounded-xl p-6">
              <h3 className="font-bold text-heading mb-3">What you get</h3>
              <ul className="space-y-2">
                {l.outcomes.map((o) => (
                  <li key={o} className="flex gap-2 text-body">
                    <Check className="w-5 h-5 text-primary flex-shrink-0" aria-hidden />
                    {o}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Container>
      </section>

      <section id="included" className="py-12 md:py-16 scroll-mt-20">
        <Container>
          <h2 className="text-2xl md:text-3xl font-bold text-heading mb-2">What&apos;s included</h2>
          <p className="text-body mb-8">
            {single ? `Everything in ${l.columns[0].code}.` : `Compare ${l.columns.map((c) => c.label).join(' and ')}.`}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm max-w-4xl">
              {!single && (
                <thead>
                  <tr className="border-b border-line">
                    <th />
                    {l.columns.map((c) => (
                      <th key={c.code} className="py-2 px-3 text-center w-36">
                        <span className="block font-bold text-heading">{c.code}</span>
                        <span className="block text-xs font-normal text-muted">{c.label}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
              )}
              {l.groups.map((g) => (
                <tbody key={g.title}>
                  <tr>
                    <th colSpan={l.columns.length + 1} className="text-left pt-6 pb-2 font-bold text-heading">{g.title}</th>
                  </tr>
                  {g.rows.map((r) => (
                    <tr key={r.label} className="border-b border-line">
                      <td className="py-2 pr-3 text-body">{r.label}</td>
                      {l.columns.map((c) => (
                        <td key={c.code} className="py-2 px-3 text-center">
                          {r.in.includes(c.code) ? (
                            <Check className="w-4 h-4 text-primary inline" aria-label="Included" />
                          ) : (
                            <span className="text-input" aria-label="Not included">–</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>

          <nav aria-label="Other individual services" className="mt-12 flex flex-wrap justify-between gap-4 border-t border-line pt-6">
            {prev ? (
              <Link href={managedSecurityHref(prev.path)} className="text-primary font-semibold hover:text-primary-hover">
                ← {prev.label}: {prev.name}
              </Link>
            ) : (
              <span />
            )}
            {next && (
              <Link href={managedSecurityHref(next.path)} className="text-primary font-semibold hover:text-primary-hover">
                {next.label}: {next.name} →
              </Link>
            )}
          </nav>
        </Container>
      </section>

      <CTABanner
        heading={`Do you need ${l.label}?`}
        description="The security self-assessment shows which gaps you have and which services close them."
        primaryCta={{ label: 'Take the self-assessment', href: '/assessments/self' }}
        secondaryCta={{ label: 'Get in touch', href: '/contact' }}
      />
    </>
  );
}
