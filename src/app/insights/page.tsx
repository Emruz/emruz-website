import { PageHeader, SectionIntro, Container, Card, CTABanner } from '@/components';
import Link from 'next/link';
import { ArrowRight, Calendar } from 'lucide-react';
import { monthYear } from '@/lib/server/insights';
import { publicInsights } from '@/lib/server/public-data';
import { subscribeAction } from '@/app/newsletter/actions';
import BotCheck from '@/components/BotCheck';

export const metadata = {
  title: 'Insights',
  description:
    'Security, cloud, and AI insights from our team. Frameworks, trends, and practical guidance for organizations.',
};

export const dynamic = 'force-dynamic';

const notices: Record<string, string> = {
  check: 'Almost done. Check your email for a link to confirm.',
  invalid: 'Please enter a valid email address.',
  limited: 'Too many attempts. Please try again later.',
  error: 'Something went wrong. Try again in a minute, or use the contact page if it keeps happening.',
};

export default async function Insights({ searchParams }: { searchParams: Promise<{ newsletter?: string }> }) {
  const notice = notices[(await searchParams).newsletter || ''];
  const insights = await publicInsights();

  return (
    <>
      {/* Hero */}
      <PageHeader
        eyebrow="Insights"
        title="Insights"
        description="Security, cloud, and AI thinking from our team. Frameworks, trends, and practical guidance for organizations serious about outcomes."
        cta={{ label: 'Subscribe for updates', href: '#subscribe' }}
      />

      {/* Insights Grid */}
      <section className="py-12 md:py-16 relative overflow-hidden">
        <div className="absolute top-0 left-0 w-96 h-96 bg-surface-tint rounded-full -ml-32 -mt-32 opacity-20"></div>
        <Container className="relative z-10">
          <SectionIntro heading="Latest Insights" />

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {insights.map((insight) => (
              <Card key={insight.slug} hoverable className="border-0 shadow-lg flex flex-col">
                {/* Category Badge */}
                <div className="mb-4">
                  <span className="inline-block bg-surface-tint text-primary text-xs font-semibold px-3 py-1 rounded-full">
                    {insight.category}
                  </span>
                </div>

                {/* Title */}
                <h3 className="text-lg font-bold text-heading mb-3 line-clamp-2">
                  {insight.title}
                </h3>

                {/* Excerpt */}
                <p className="text-body text-sm mb-4 flex-grow line-clamp-3">
                  {insight.excerpt}
                </p>

                {/* Date */}
                <div className="flex items-center gap-2 text-xs text-muted mb-4">
                  <Calendar className="w-4 h-4" />
                  {monthYear(insight.published_on)}
                </div>

                {/* Read More Link */}
                <Link
                  href={`/insights/${insight.slug}`}
                  className="inline-flex items-center gap-2 text-primary font-semibold hover:text-primary-hover"
                >
                  Read More <ArrowRight className="w-4 h-4" />
                </Link>
              </Card>
            ))}
          </div>
        </Container>
      </section>

      {/* Newsletter */}
      <section id="subscribe" className="scroll-mt-20 bg-surface-tint py-12 md:py-16">
        <Container>
          <SectionIntro
            heading="Stay Updated"
            description="Subscribe for security, cloud, and AI insights delivered monthly"
          />

          <div className="max-w-2xl mx-auto">
            <Card className="border-0 shadow-lg p-8">
              <form action={subscribeAction} className="space-y-4">
                <BotCheck />
                <div>
                  <label
                    htmlFor="email"
                    className="block text-sm font-semibold text-heading mb-2"
                  >
                    Email Address
                  </label>
                  <input
                    type="email"
                    id="email"
                    name="email"
                    required
                    autoComplete="email"
                    placeholder="your@email.com"
                    className="w-full px-4 py-3 border border-input rounded-lg focus:border-primary focus:ring-2 focus:ring-primary-soft"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full bg-primary text-on-primary py-3 rounded-lg font-semibold hover:bg-primary-hover transition-colors"
                >
                  Subscribe
                </button>

                {notice && (
                  <p role="status" className="text-sm font-semibold text-primary-hover text-center">
                    {notice}
                  </p>
                )}

                <p className="text-xs text-body text-center">
                  We email when we publish something worth reading. Unsubscribe any time. We use your email only for these updates. See our <Link href="/privacy" className="underline">privacy policy</Link>.
                </p>
              </form>
            </Card>
          </div>
        </Container>
      </section>

      {/* CTA */}
      <CTABanner
        heading="Ready to work with us?"
        description="Whether you're looking for insights or ready to engage, let's connect."
        primaryCta={{
          label: 'Schedule an assessment',
          href: '/contact?topic=Assessment',
        }}
        secondaryCta={{
          label: 'Get in touch',
          href: '/contact',
        }}
      />
    </>
  );
}
