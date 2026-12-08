import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DetailHeader, Container } from '@/components';
import { db } from '@/lib/server/db';
import { LOW_PRIORITY } from '@/lib/server/email-core';
import { isAdmin, requireAccount } from '@/lib/server/session';
import { siteSettings } from '@/lib/server/settings';

export const metadata = { title: 'Email', robots: { index: false } };

interface Row {
  day: string;
  kind: string;
  status: 'sent' | 'failed' | 'held' | 'duplicate';
  n: number;
}

const DAYS = 14;

/** What the site emails, per UTC day and kind (#149), against the daily budget. */
export default async function EmailPage() {
  const account = await requireAccount('/admin/email');
  if (!isAdmin(account)) notFound();
  const [rows, settings] = await Promise.all([
    db()<Row[]>`
      select to_char(created_at at time zone 'utc', 'YYYY-MM-DD') as day, kind, status, count(*)::int as n
      from email_log where created_at > now() - make_interval(days => ${DAYS})
      group by 1, 2, 3 order by 1 desc, 2`,
    siteSettings(),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  const sentToday = rows.filter((r) => r.day === today && r.status === 'sent').reduce((t, r) => t + r.n, 0);
  const days = [...new Set(rows.map((r) => r.day))];
  const kinds = [...new Set(rows.map((r) => r.kind))].sort();
  const cell = (day: string, kind: string, status: Row['status']) => rows.find((r) => r.day === day && r.kind === kind && r.status === status)?.n ?? 0;

  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Admin', href: '/admin/motiv' }, { label: 'Email' }]}
        title="Email"
        summary="Every email the site tried to send in the last two weeks, per day (UTC, as Resend counts) and kind."
      />
      <section className="py-8">
        <Container>
          <div className="rounded-xl border border-line p-5 mb-8 max-w-2xl">
            <p className="text-heading">
              <span className="text-2xl font-bold">{sentToday}</span> sent today of a budget of{' '}
              <span className="font-semibold">{settings.emailDailyBudget}</span>.
            </p>
            <p className="text-sm text-body mt-2">
              At the budget, these are not sent for the rest of the UTC day: {[...LOW_PRIORITY].join(', ')}. Everything else still goes. Change the budget on{' '}
              <Link href="/admin/settings" className="text-primary underline">
                Site settings
              </Link>
              .
            </p>
            <p className="text-sm text-muted mt-2">
              Held: over the budget, not sent. Duplicate: the same confirmation went to that address in the last 7 days.
            </p>
          </div>
          {days.length === 0 && <p className="text-body">Nothing sent in the last {DAYS} days.</p>}
          {days.length > 0 && (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="text-left text-muted border-b border-line">
                    <th className="py-2 pr-4 font-semibold">Day</th>
                    {kinds.map((k) => (
                      <th key={k} className="py-2 pr-4 font-semibold">
                        {k}
                      </th>
                    ))}
                    <th className="py-2 pr-4 font-semibold">Sent</th>
                    <th className="py-2 pr-4 font-semibold">Held</th>
                    <th className="py-2 pr-4 font-semibold">Duplicate</th>
                    <th className="py-2 pr-4 font-semibold">Failed</th>
                  </tr>
                </thead>
                <tbody>
                  {days.map((d) => {
                    const total = (s: Row['status']) => rows.filter((r) => r.day === d && r.status === s).reduce((t, r) => t + r.n, 0);
                    return (
                      <tr key={d} className="border-b border-line text-body">
                        <td className="py-2 pr-4 text-heading font-medium whitespace-nowrap">{d}</td>
                        {kinds.map((k) => (
                          <td key={k} className="py-2 pr-4">
                            {cell(d, k, 'sent') || ''}
                          </td>
                        ))}
                        <td className="py-2 pr-4 font-semibold text-heading">{total('sent')}</td>
                        <td className="py-2 pr-4">{total('held') || ''}</td>
                        <td className="py-2 pr-4">{total('duplicate') || ''}</td>
                        <td className="py-2 pr-4 text-danger-strong">{total('failed') || ''}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Container>
      </section>
    </>
  );
}
