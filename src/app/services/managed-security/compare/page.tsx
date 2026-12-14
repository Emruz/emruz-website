import { DetailHeader, Container, CTABanner } from '@/components';
import { MANAGED_SECURITY_COMPARE, POWERED_BY } from '@/content/packages';
import PackagePortfolio from '@/components/PackagePortfolio';
import IndividualServices from '@/components/IndividualServices';
import ServicesGlossary from '@/components/ServicesGlossary';
import { alphabetical, capabilities, type CapabilityCode } from '@/content/packages';

export const metadata = {
  title: 'Compare managed security: EDR, MDR, XDR, ΔDR and individual services',
  description:
    'Managed security services resold from WhiteDog Cyber, from endpoint protection to full detect, defend and respond coverage with compliance reporting, in eleven editions, plus individual services you can buy on their own.',
};

export default function ComparePage() {
  const codes = alphabetical(Object.keys(capabilities) as CapabilityCode[]);

  return (
    <>
      <DetailHeader
        breadcrumbs={[
          { label: 'Home', href: '/' },
          { label: 'Services', href: '/services' },
          { label: 'Managed Security', href: MANAGED_SECURITY_COMPARE },
          { label: 'Compare' },
        ]}
        title="Compare managed security"
        summary="Managed security services resold from WhiteDog Cyber: EDR, MDR, XDR and ΔDR in eleven editions, plus individual services for posture, identity, network access, training, data and backup. Start where you are and grow; each card shows exactly what's included."
        primaryCta={{ label: 'Help me choose', href: '/assessments' }}
        secondaryCta={{ label: 'Talk to us', href: '/contact?topic=packages' }}
        sections={[
          { label: 'Packages', href: '#packages' },
          { label: 'Individual services', href: '#individual-services' },
          { label: 'Capability glossary', href: '#glossary' },
        ]}
      />

      <section id="packages" className="py-10 md:py-12 bg-surface scroll-mt-20">
        <Container>
          <PackagePortfolio filters />
          <p className="mt-6 text-sm text-muted">
            Every edition is monitored and managed by WhiteDog Cyber&apos;s 24x7 SOC. From MDR up, editions also include the AI-driven
            SIEM, continuous incident response, exposure management and continuous pen testing. Scope and pricing are set per engagement.
          </p>
          <p className="mt-2 text-xs text-muted">{POWERED_BY}</p>
        </Container>
      </section>

      <section id="individual-services" className="py-12 md:py-16 scroll-mt-20">
        <Container>
          <h2 className="text-2xl md:text-3xl font-bold text-heading mb-2">Individual services</h2>
          <p className="text-body mb-8">
            Managed services you can buy on their own or alongside any EDR, MDR, XDR or ΔDR edition.
          </p>
          <IndividualServices />
        </Container>
      </section>

      <section id="glossary" className="py-12 md:py-16 bg-surface border-t border-line scroll-mt-20">
        <Container>
          <h2 className="text-2xl md:text-3xl font-bold text-heading mb-2">Capability glossary</h2>
          <p className="text-body mb-8">What each abbreviation on the package cards means.</p>
          <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-5">
            {codes.map((c) => (
              <div key={c} className="flex gap-4">
                <dt className="w-20 flex-shrink-0">
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full border bg-surface text-body border-line">
                    {c}
                  </span>
                </dt>
                <dd>
                  <p className="font-semibold text-heading">{capabilities[c].name}</p>
                  <p className="text-sm text-body">{capabilities[c].description}</p>
                </dd>
              </div>
            ))}
          </dl>
          <ServicesGlossary />
        </Container>
      </section>

      <CTABanner
        heading="Not sure which edition fits?"
        description="A short assessment shows where you are today and which package closes the gaps that matter."
        primaryCta={{ label: 'Schedule an assessment', href: '/contact?topic=Managed%20Security%20Assessment' }}
        secondaryCta={{ label: 'Get in touch', href: '/contact' }}
      />
    </>
  );
}
