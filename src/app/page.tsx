import Image from 'next/image';
import Link from 'next/link';
import { Container } from '@/components';
import WaitlistForm from '@/components/WaitlistForm';
import { motivPrivacy, softwareProducts } from '@/content/products';
import { siteSettings } from '@/lib/server/settings';
import { ASSISTANT_NAME } from '@/lib/brand';

// Home, software first (#113, panel product/ux/panel/home-layout, option A): what Emruz makes,
// how they connect (#141: right under the hero; #181: after the products on phones), the three products, privacy, then one row for businesses and a short FAQ.
// Phone tap targets (#181): FAQ rows, For businesses links and Motiv privacy details are at least 44px tall (min-h-11).

export const metadata = {
  title: { absolute: 'Emruz | Private meeting notes and Claude skills' },
  description:
    'Motiv records and transcribes meetings on your computer, and Emruz kits check every release. Motiv Brain, coming soon, will give your AI tools a memory.',
};

/** Hero (#141): one main action, Try Motiv free. The download page tells phone visitors to open it on a computer. */
const motiv = softwareProducts.find((p) => p.slug === 'motiv')!;

const together = [
  { title: 'Motiv records the meeting', text: 'Motiv records and transcribes your calls on your computer, then writes summaries and action items with the AI you pick.' },
  { title: 'Motiv Brain will remember it', comingSoon: true, text: 'Planned: send meetings from Motiv to Motiv Brain, so your AI tools can use them as memory.' },
  { title: 'Emruz kits check the work', text: 'Claude skills that test releases and record technical decisions. Planned: they will read your project context from Motiv Brain.' },
];

const business = [
  { label: 'Security, cloud and AI services', href: '/services' },
  { label: 'Assessments', href: '/assessments' },
  { label: 'Managed security', href: '/services/managed-security/compare' },
];

/** FAQ (#181): "Can I start for free?" first, because it answers the hero's one action. */
const faq = [
  {
    q: 'Can I start for free?',
    a: 'Yes. Motiv has a free version, and the Free Kit, 2 to 3 skills from every Emruz kit, works with any Emruz account.',
  },
  {
    q: 'Do I need all three products?',
    a: 'No. Motiv and the kits each work on their own, and Motiv Brain will too. Connecting Motiv meetings and the kits to Motiv Brain is planned.',
  },
  { q: 'When is Motiv Brain available?', a: "It isn't available yet. Join the waiting list on the Motiv Brain page and we'll email you when it is." },
];

export default async function Home() {
  const { motivLeaseDays } = await siteSettings();
  /** Approved Motiv privacy claims, word for word from the Motiv page. */
  const privacy = motivPrivacy(motivLeaseDays).slice(0, 3);
  const questions = [faq[0], faq[1], { q: 'Where does my meeting audio go?', a: privacy[0].description }, ...faq.slice(2)];
  return (
    <>
      {/* Hero: one filled button, Try Motiv free, with the price under it (#141) */}
      <section aria-labelledby="hero-heading" className="border-b border-line bg-surface-tint py-12 md:py-16">
        <Container>
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2 lg:items-center lg:gap-12">
            <div className="max-w-3xl">
              <h1 id="hero-heading" className="text-4xl md:text-5xl font-bold leading-tight text-heading">Private AI tools that work together</h1>
              <p className="mt-4 text-lg md:text-xl leading-relaxed text-body">
                Start with Motiv: it records your meetings on your own computer and turns them into summaries and action items, using a local model or a cloud provider you choose.
              </p>
              <Link
                href="/motiv/download"
                className="mt-7 inline-flex items-center rounded-lg bg-primary px-6 py-3 font-semibold text-on-primary hover:bg-primary-hover"
              >
                Try Motiv free
              </Link>
              <p className="mt-3 text-sm text-body">{motiv.price}</p>
            </div>
            {/* Motiv in the first screen (#181): the summary and assistant panes (transcript and sidebar cropped out),
                right half on desktop, under the price line on phones */}
            <Image
              src="/home/motiv-hero.png"
              width={856}
              height={668}
              alt={`Motiv showing the AI summary of a recorded meeting, with attendees and a progress summary, and ${ASSISTANT_NAME} answering a question about the meeting.`}
              preload
              sizes="(min-width: 1024px) 50vw, 100vw"
              className="h-auto w-full rounded-lg border border-line shadow-sm"
            />
          </div>
        </Container>
      </section>

      {/* Phones (#181): the products band comes right after the hero, so the kits card starts within two screens;
          from 1024px "How they will work together" stays right under the hero (#141). Neither section has a link
          before the cards, so focus order matches what is seen. */}
      <div className="flex flex-col">
      {/* Products: one card each, one named link each; Motiv Brain takes waitlist sign-ups */}
      <section id="products" aria-labelledby="products-heading" className="lg:order-2 scroll-mt-20 py-12 md:py-16">
        <Container>
          <h2 id="products-heading" className="text-2xl md:text-3xl font-bold text-heading">The products</h2>
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {softwareProducts.map((p) => (
              <article key={p.slug} id={p.slug} className="scroll-mt-20 flex flex-col rounded-xl border border-line bg-page p-6">
                {p.screenshot && (
                  <Image
                    src={p.screenshot.src}
                    width={p.screenshot.width}
                    height={p.screenshot.height}
                    alt={p.screenshot.alt}
                    loading="lazy"
                    sizes="(min-width: 768px) 33vw, 100vw"
                    className="mb-5 h-auto w-full rounded-lg border border-line"
                  />
                )}
                <div className="flex items-center gap-3">
                  <h3 className="text-xl font-bold text-heading">{p.name}</h3>
                  {p.slug === 'motiv' && (
                    <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs font-semibold text-on-primary">Start here</span>
                  )}
                  {(p.comingSoon || !p.href) && (
                    <span className="rounded-full bg-surface-tint px-2.5 py-0.5 text-xs font-semibold text-primary">Coming soon</span>
                  )}
                </div>
                <p className="mt-2 text-body">{p.value}</p>
                {p.href ? (
                  <>
                    <p className="mt-3 text-sm font-medium text-heading">{p.price}</p>
                    <Link href={p.href} className="mt-auto pt-4 font-semibold text-primary hover:text-primary-hover">
                      {p.linkLabel} <span aria-hidden="true">→</span>
                    </Link>
                  </>
                ) : (
                  <div className="mt-auto">
                    <WaitlistForm product={p.slug} productName={p.name} source="/" label={`Email me when ${p.name} is available`} />
                  </div>
                )}
              </article>
            ))}
          </div>
          <p className="mt-6">
            <Link href="/products" className="inline-flex min-h-11 items-center font-semibold text-primary hover:text-primary-hover">
              See all products <span aria-hidden="true">&nbsp;→</span>
            </Link>
          </p>
        </Container>
      </section>

      {/* Better together: right under the hero (#141), an ordered list, not only a diagram */}
      <section aria-labelledby="together-heading" className="lg:order-1 bg-surface py-12 md:py-16">
        <Container>
          <h2 id="together-heading" className="text-2xl md:text-3xl font-bold text-heading">How they will work together</h2>
          <ol className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {together.map((step, i) => (
              <li key={step.title} className="flex gap-4">
                <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-on-primary" aria-hidden="true">
                  {i + 1}
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-heading">{step.title}</h3>
                    {step.comingSoon && (
                      <span className="rounded-full bg-page px-2.5 py-0.5 text-xs font-semibold text-primary">Coming soon</span>
                    )}
                  </div>
                  <p className="mt-1 text-body">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </Container>
      </section>
      </div>

      {/* Privacy: approved Motiv claims only; the heading names Motiv so "No usage tracking" isn't read as a claim about the site (#181) */}
      <section aria-labelledby="privacy-heading" className="py-12 md:py-16">
        <Container>
          <h2 id="privacy-heading" className="text-2xl md:text-3xl font-bold text-heading">What Motiv keeps on your computer and what it sends</h2>
          <dl className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {privacy.map((item) => (
              <div key={item.title}>
                <dt className="font-semibold text-heading">{item.title}</dt>
                <dd className="mt-1 text-body">{item.description}</dd>
              </div>
            ))}
          </dl>
          <Link href="/motiv#privacy" className="mt-4 inline-flex min-h-11 items-center font-semibold text-primary hover:text-primary-hover">
            Motiv privacy details <span aria-hidden="true">→</span>
          </Link>
        </Container>
      </section>

      {/* For businesses: one row of links; every service URL is unchanged */}
      <section aria-labelledby="business-heading" className="border-y border-line bg-surface py-10">
        <Container>
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 id="business-heading" className="text-2xl font-bold text-heading">For businesses</h2>
              <p className="mt-1 text-body">Consulting on security, cloud and AI, plus assessments and managed security.</p>
            </div>
            <ul className="flex flex-wrap gap-x-6">
              {business.map((b) => (
                <li key={b.href}>
                  <Link href={b.href} className="inline-flex min-h-11 items-center font-semibold text-primary hover:text-primary-hover">
                    {b.label} <span aria-hidden="true">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </Container>
      </section>

      {/* FAQ: native details/summary */}
      <section aria-labelledby="faq-heading" className="py-12 md:py-16">
        <Container size="sm">
          <h2 id="faq-heading" className="text-2xl md:text-3xl font-bold text-heading">Questions</h2>
          <div className="mt-6 divide-y divide-line rounded-xl border border-line">
            {questions.map((item) => (
              <details key={item.q} className="group px-5 py-1.5">
                <summary className="min-h-11 cursor-pointer py-2.5 font-semibold text-heading">{item.q}</summary>
                <p className="pb-2.5 text-body">{item.a}</p>
              </details>
            ))}
          </div>
        </Container>
      </section>
    </>
  );
}
