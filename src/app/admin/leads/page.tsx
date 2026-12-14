import { notFound } from 'next/navigation';
import { ASSISTANT_NAME } from '@/lib/brand';
import LiveSearch from '@/components/LiveSearch';
import { DetailHeader, Container } from '@/components';
import { CALL_WINDOWS, LEAD_TOPICS, type CallSlot } from '@/modules/chat';
import { db } from '@/lib/server/db';
import { isAdmin, requireAccount } from '@/lib/server/session';

export const metadata = { title: 'Chat leads', robots: { index: false } };

interface Row {
  id: string;
  kind: 'lead' | 'call';
  name: string;
  email: string;
  company: string | null;
  topic: string;
  time_zone: string | null;
  slots: CallSlot[];
  note: string | null;
  status: 'unconfirmed' | 'confirmed';
  routed_to: string | null;
  notified_at: Date | null;
  question: string | null;
  created_at: Date;
}

const fmt = (d: Date) => new Date(d).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', dateStyle: 'medium', timeStyle: 'short' });

// Leads and call requests from the chat (#96), newest first. Confirmed ones are also emailed to the team for their topic.
export default async function ChatLeadsPage() {
  const account = await requireAccount('/admin/leads');
  if (!isAdmin(account)) notFound();
  const rows = await db()<Row[]>`
    select l.id, l.kind, l.name, l.email, l.company, l.topic, l.time_zone, l.slots, l.note, l.status, l.routed_to, l.notified_at,
      c.question, l.created_at
    from chat_leads l left join chat_logs c on c.id = l.log_id
    where l.org = 'emruz'
    order by l.created_at desc limit 200`;
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Admin', href: '/admin/motiv' }, { label: 'Chat leads' }]}
        title="Chat leads"
        summary={`Details left in the ${ASSISTANT_NAME} chat and call requests. Each is emailed to sales or support once the visitor confirms their email.`}
      />
      <section className="py-8">
        <Container>
          {rows.length === 0 && <p className="text-body">No leads yet.</p>}
          <LiveSearch placeholder="Search leads" className="max-w-xl mb-6" />
          <ul data-search-list className="space-y-4">
            {rows.map((r) => (
              <li key={r.id} className="rounded-xl border border-line p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold text-heading">
                    {r.kind === 'call' ? 'Call request' : 'Lead'}: {r.name}{' '}
                    <a href={`mailto:${r.email}`} className="font-normal text-primary">{r.email}</a>
                    {r.company && <span className="font-normal text-muted"> · {r.company}</span>}
                  </p>
                  <p className="text-xs text-muted">
                    {fmt(r.created_at)}
                    {r.status === 'unconfirmed' && <span className="ml-2 font-semibold text-warning-strong">Not confirmed</span>}
                    {r.status === 'confirmed' && !r.notified_at && <span className="ml-2 font-semibold text-danger-strong">Email failed</span>}
                  </p>
                </div>
                <p className="text-sm text-body mt-1">
                  Topic: {LEAD_TOPICS[r.topic]?.label ?? r.topic}
                  {r.routed_to && <> · sent to {r.routed_to}</>}
                </p>
                {r.kind === 'call' && r.slots.length > 0 && (
                  <ul className="mt-2 text-sm text-heading">
                    {r.slots.map((s) => (
                      <li key={`${s.day}-${s.window}`}>{s.day}, {CALL_WINDOWS[s.window] ?? s.window} ({r.time_zone})</li>
                    ))}
                  </ul>
                )}
                {r.note && <p className="mt-3 text-heading whitespace-pre-wrap">{r.note}</p>}
                {r.question && <p className="mt-2 text-sm text-muted">Asked the chat: {r.question}</p>}
              </li>
            ))}
          </ul>
        </Container>
      </section>
    </>
  );
}
