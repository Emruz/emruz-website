import Link from 'next/link';
import LiveSearch from '@/components/LiveSearch';
import { notFound } from 'next/navigation';
import { DetailHeader, Container } from '@/components';
import { allInsights, monthYear } from '@/lib/server/insights';
import { subscribers } from '@/lib/server/newsletter';
import { isAdmin, requireAccount } from '@/lib/server/session';
import { setPublished } from './actions';

export const metadata = { title: 'Insights admin', robots: { index: false } };

export default async function InsightsAdmin({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const account = await requireAccount('/admin/insights');
  if (!isAdmin(account)) notFound();
  const { deleted } = await searchParams;
  const [rows, subs] = await Promise.all([allInsights(), subscribers()]);
  const active = subs.filter((s) => s.confirmed_at && !s.unsubscribed_at).length;
  const pending = subs.filter((s) => !s.confirmed_at && !s.unsubscribed_at).length;

  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Admin', href: '/admin/motiv' }, { label: 'Insights' }]}
        title="Insights"
        summary="Write, edit and publish articles. Drafts are only visible to admins."
        primaryCta={{ label: 'New article', href: '/admin/insights/new' }}
        secondaryCta={{ label: 'View insights', href: '/insights' }}
      />
      <section className="py-8">
        <Container>
          {deleted && <p className="mb-4 text-sm font-semibold text-success-strong">Article deleted.</p>}
<LiveSearch placeholder="Search articles" className="max-w-xl mb-6" />
          <ul data-search-list className="divide-y divide-line border-y border-line">
            {rows.map((r) => (
              <li key={r.slug} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-medium text-heading">
                    <Link href={`/admin/insights/${r.slug}`} className="hover:text-primary">{r.title}</Link>
                  </p>
                  <p className="text-xs text-muted">
                    {r.category || 'No category'} · {monthYear(r.published_on)} ·{' '}
                    {r.published ? <span className="text-success-strong font-semibold">Published</span> : <span className="text-warning-strong font-semibold">Draft</span>}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <Link href={`/insights/${r.slug}`} className="text-body hover:text-heading">View</Link>
                  <Link href={`/admin/insights/${r.slug}`} className="text-primary font-semibold">Edit</Link>
                  <form action={setPublished}>
                    <input type="hidden" name="slug" value={r.slug} />
                    <input type="hidden" name="published" value={String(!r.published)} />
                    <button className="px-3 py-1 rounded-lg border border-input font-semibold hover:bg-surface">
                      {r.published ? 'Unpublish' : 'Publish'}
                    </button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
          {rows.length === 0 && <p className="text-body">No articles yet.</p>}

          <div className="mt-10 rounded-xl border border-line p-5">
            <h2 className="text-lg font-bold text-heading">Newsletter subscribers</h2>
            <p className="text-sm text-body mt-1">
              {active} confirmed · {pending} waiting for confirmation · {subs.length - active - pending} unsubscribed
            </p>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- file download */}
            <a href="/admin/insights/subscribers" className="mt-3 inline-block text-sm text-primary font-semibold">
              Download subscribers (CSV)
            </a>
          </div>
        </Container>
      </section>
    </>
  );
}
