import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DetailHeader, Container } from '@/components';
import { db } from '@/lib/server/db';
import { BOT_FAIL_LOG_PER_HOUR, BOT_FAIL_REASONS } from '@/lib/server/bot-check-core';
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

interface FailRow {
  day: string;
  reason: string;
  form: string;
  n: number;
  capped: boolean;
}

const DAYS = 14;

/** What the site emails, per UTC day and kind (#149), against the daily budget, and bot check failures (#158). */
export default async function EmailPage() {
  const account = await requireAccount('/admin/email');
  if (!isAdmin(account)) notFound();
  const [rows, settings, fails] = await Promise.all([
    db()<Row[]>`
      select to_char(created_at at time zone 'utc', 'YYYY-MM-DD') as day, kind, status, count(*)::int as n
      from email_log where created_at > now() - make_interval(days => ${DAYS})
      group by 1, 2, 3 order by 1 desc, 2`,
    siteSettings(),
    // Bot check failures by reason and form (#158); logging is capped per reason per hour
    db()<FailRow[]>`
      select to_char(at at time zone 'utc', 'YYYY-MM-DD') as day, coalesce(detail->>'reason', '') as reason,
        coalesce(detail->>'form', '') as form, count(*)::int as n, bool_or(coalesce((detail->>'capped')::boolean, false)) as capped
      from events where kind = 'bot_check_failed' and at > now() - make_interval(days => ${DAYS})
      group by 1, 2, 3 order by 1 desc`,
  ]);
  const failDays = [...new Set(fails.map((r) => r.day))];
  const failCell = (day: string, reason: string) => {
    const hits = fails.filter((r) => r.day === day && r.reason === reason);
    const n = hits.reduce((t, r) => t + r.n, 0);
    return n ? `${n}${hits.some((r) => r.capped) ? '+' : ''}` : '';
  };
  const failForms = (day: string) => {
    const by = new Map<string, number>();
    for (const r of fails) if (r.day === day) by.set(r.form, (by.get(r.form) ?? 0) + r.n);
    return [...by].sort((a, b) => b[1] - a[1]).map(([f, n]) => `${f || 'unknown'} ${n}`).join(', ');
  };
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

          <h2 className="text-xl font-bold text-heading mt-12 mb-2">Bot check failures</h2>
          <p className="text-sm text-body mb-4 max-w-2xl">
            Public form posts that failed the bot check, per day (UTC) and reason, with the forms they came from. No address or answer is kept. Up to{' '}
            {BOT_FAIL_LOG_PER_HOUR} are logged per reason each hour; a + means more came in and weren&apos;t counted. A rise in one form with no change in
            others usually means that form is broken: missing or expired is the browser not solving the challenge, signature or answer is a forged post,
            honeypot is the hidden field filled in, too-fast is a post under two seconds, replay is an answer used twice.
          </p>
          {failDays.length === 0 && <p className="text-body">No failures in the last {DAYS} days.</p>}
          {failDays.length > 0 && (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="text-left text-muted border-b border-line">
                    <th className="py-2 pr-4 font-semibold">Day</th>
                    {BOT_FAIL_REASONS.map((r) => (
                      <th key={r} className="py-2 pr-4 font-semibold">
                        {r}
                      </th>
                    ))}
                    <th className="py-2 pr-4 font-semibold">Forms</th>
                  </tr>
                </thead>
                <tbody>
                  {failDays.map((d) => (
                    <tr key={d} className="border-b border-line text-body">
                      <td className="py-2 pr-4 text-heading font-medium whitespace-nowrap">{d}</td>
                      {BOT_FAIL_REASONS.map((r) => (
                        <td key={r} className="py-2 pr-4">
                          {failCell(d, r)}
                        </td>
                      ))}
                      <td className="py-2 pr-4 text-muted">{failForms(d)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Container>
      </section>
    </>
  );
}
