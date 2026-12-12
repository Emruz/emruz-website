import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Calendar } from 'lucide-react';
import { DetailHeader, Container, CTABanner } from '@/components';
import { getInsight, monthYear, renderMarkdown } from '@/lib/server/insights';
import { publicInsight, publicInsights } from '@/lib/server/public-data';
import { currentAccount, isAdmin } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const a = await publicInsight((await params).slug);
  if (!a) return {};
  return { title: a.title, description: a.excerpt };
}

export default async function InsightPage({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const admin = isAdmin(await currentAccount());
  // Published ones come from the snapshot (#179); drafts from the database, for admins
  const a = (await publicInsight(slug)) ?? (admin ? await getInsight(slug) : null);
  // Drafts are visible to admins only, as a preview
  if (!a || (!a.published && !admin)) notFound();
  const others = (await publicInsights(4)).filter((i) => i.slug !== a.slug).slice(0, 3);

  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Insights', href: '/insights' }, { label: a.category }]}
        title={a.title}
        summary={a.excerpt}
        primaryCta={admin ? { label: 'Edit', href: `/admin/insights/${a.slug}` } : undefined}
      />
      {!a.published && (
        <div className="bg-warning-surface text-warning-strong text-sm">
          <Container className="py-2">Draft. Only admins can see this page.</Container>
        </div>
      )}

      <article className="py-10 md:py-12">
        <Container>
          <div className="max-w-3xl">
            <p className="flex items-center gap-3 text-sm text-muted mb-8">
              <span className="bg-surface-tint text-primary text-xs font-semibold px-3 py-1 rounded-full">{a.category}</span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-4 h-4" aria-hidden /> {monthYear(a.published_on)}
              </span>
            </p>
            <div className="prose-article" dangerouslySetInnerHTML={{ __html: renderMarkdown(a.body) }} />
            {a.related_href && (
              <p className="mt-10 pt-6 border-t border-line text-body">
                Related:{' '}
                <Link href={a.related_href} className="text-primary font-semibold hover:text-primary-hover">
                  {a.related_label || a.related_href} →
                </Link>
              </p>
            )}
          </div>

          {others.length > 0 && (
          <div className="mt-12">
            <h2 className="text-xl font-bold text-heading mb-4">More insights</h2>
            <ul className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {others.map((o) => (
                <li key={o.slug}>
                  <Link
                    href={`/insights/${o.slug}`}
                    className="block h-full rounded-xl border border-line p-5 hover:shadow-md transition-shadow"
                  >
                    <span className="text-xs font-semibold text-primary">{o.category}</span>
                    <span className="block mt-1 font-semibold text-heading">{o.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          )}
        </Container>
      </article>

      <CTABanner
        heading="Want to talk this through?"
        description="A short conversation is often the fastest way to see where you stand and what to do next."
        primaryCta={{ label: 'Schedule an assessment', href: '/contact?topic=Assessment' }}
        secondaryCta={{ label: 'Get in touch', href: '/contact' }}
      />
    </>
  );
}
