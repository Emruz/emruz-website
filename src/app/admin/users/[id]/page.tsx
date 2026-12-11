import { notFound } from 'next/navigation';
import { DetailHeader, Container } from '@/components';
import { isUuid } from '@/lib/server/api';
import { db } from '@/lib/server/db';
import { changeStatus, emailChangesFor, STATUS_LABEL, type EmailChange } from '@/lib/server/email-changes';
import { getProfile } from '@/lib/server/profile';
import { fmtDate } from '@/lib/server/queries';
import { isAdmin, requireAccount } from '@/lib/server/session';
import { supportCancelChange, supportChangeEmail, viewAs } from '../actions';

export const metadata = { title: 'Account support', robots: { index: false } };

const MESSAGES: Record<string, [string, boolean]> = {
  confirm_sent: ['Confirmation link sent to the new address. The default changes when it is opened there. The old address was told.', true],
  taken: ['Another account already uses that address.', false],
  invalid: ['Enter a valid email address.', false],
  note: ['Say how you checked who they are (at least 10 characters).', false],
  failed: ['The confirmation email could not be sent. The change is waiting; try again shortly.', false],
  none: ['Account not found.', false],
  cancelled: ['Change cancelled.', true],
  unchanged: ['That change was no longer pending.', false],
};

const ACTION: Record<EmailChange['action'], string> = { add: 'Add', default: 'Make default', remove: 'Remove' };
const input = 'w-full px-3 py-2 border border-input rounded-lg text-sm focus:border-primary focus:ring-2 focus:ring-primary-soft';
const when = (d: Date) => new Date(d).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';

export default async function AccountSupport({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ email?: string }> }) {
  const { id } = await params;
  const me = await requireAccount(`/admin/users/${id}`);
  if (!isAdmin(me) || !isUuid(id)) notFound();
  const profile = await getProfile(id);
  if (!profile) notFound();
  const { email: msgKey } = await searchParams;
  const msg = msgKey && Object.hasOwn(MESSAGES, msgKey) ? MESSAGES[msgKey] : null;
  const [changes, identities, events] = await Promise.all([
    emailChangesFor(id),
    db()<{ provider: string; email: string | null; email_verified: boolean; linked_at: Date }[]>`
      select provider, email, email_verified, linked_at from identities where account_id = ${id} order by linked_at`,
    db()<{ at: Date; kind: string; actor: string | null }[]>`
      select at, kind, actor from events
      where account_id = ${id} or (kind like 'security_%' and detail->>'accountId' = ${id})
      order by at desc limit 30`,
  ]);

  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Accounts', href: '/admin/users' }, { label: 'Support' }]}
        title={profile.name || profile.email}
        summary={profile.name ? profile.email : 'Account support'}
      />
      <section className="py-8">
        <Container>
          <div className="max-w-3xl space-y-6">
            {msg && (
              <p role="status" className={`text-sm font-semibold ${msg[1] ? 'text-success-strong' : 'text-danger-strong'}`}>{msg[0]}</p>
            )}

            <div className="rounded-xl border border-line bg-page p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h2 className="text-lg font-semibold text-heading">Email addresses</h2>
                {id !== me.id && (
                  <form action={viewAs}>
                    <input type="hidden" name="account" value={id} />
                    <button className="px-3 py-1.5 rounded-lg text-sm font-semibold border border-input hover:bg-surface">View as</button>
                  </form>
                )}
              </div>
              <ul className="mt-3 space-y-1 text-sm text-body">
                {profile.emails.map((e) => (
                  <li key={e.email}>
                    {e.email}
                    {e.isDefault && <span className="ml-2 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-surface-tint text-primary border border-primary-soft">Default</span>}
                  </li>
                ))}
              </ul>
              <h3 className="mt-5 text-sm font-semibold text-heading">Sign-in methods</h3>
              <ul className="mt-1 space-y-1 text-sm text-body">
                {identities.map((i, n) => (
                  <li key={n}>
                    {i.provider} · {i.email ?? 'no email'}{i.email_verified ? '' : ' (not verified)'} · linked {fmtDate(i.linked_at)}
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-line bg-page p-6">
              <h2 className="text-lg font-semibold text-heading">Email changes</h2>
              {changes.length === 0 ? (
                <p className="mt-2 text-sm text-muted">None.</p>
              ) : (
                <ul className="mt-3 divide-y divide-line border-y border-line">
                  {changes.map((c) => {
                    const status = changeStatus(c);
                    const open = status === 'awaiting_approval' || status === 'awaiting_confirmation';
                    return (
                      <li key={c.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm">
                        <div>
                          <p className="font-medium text-heading">{ACTION[c.action]}: {c.email}</p>
                          <p className="text-xs text-muted">
                            {when(c.created_at)} · from {c.from_email} · {c.requested_by === 'self' ? 'by the account owner' : `by ${c.requested_by.replace(/^admin:/, 'support ')}`}
                          </p>
                          <p className="text-xs text-muted">
                            {STATUS_LABEL[status]}
                            {c.cancel_reason && ` (${c.cancel_reason})`}
                            {c.refused_at && ` · "Not you?" opened ${when(c.refused_at)}`}
                          </p>
                          {c.note && <p className="text-xs text-body mt-1">Identity check: {c.note}</p>}
                        </div>
                        {open && (
                          <form action={supportCancelChange}>
                            <input type="hidden" name="account" value={id} />
                            <input type="hidden" name="change" value={c.id} />
                            <button className="text-sm font-semibold text-danger-strong hover:underline">Cancel change</button>
                          </form>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="rounded-xl border border-line bg-page p-6">
              <h2 className="text-lg font-semibold text-heading">Change the default email (lost mailbox)</h2>
              <p className="mt-1 text-sm text-body">
                For a customer who can&apos;t open their default address. Check who they are first (for example a call to a number on file,
                or a payment detail only they would know). We send a confirmation link to the new address and tell the old one.
                Recorded with your admin email and the note.
              </p>
              <form action={supportChangeEmail} className="mt-4 space-y-3">
                <input type="hidden" name="account" value={id} />
                <div>
                  <label htmlFor="email" className="block text-sm font-semibold text-heading mb-1">New default email</label>
                  <input id="email" name="email" type="email" required maxLength={254} className={input} />
                </div>
                <div>
                  <label htmlFor="note" className="block text-sm font-semibold text-heading mb-1">How you checked their identity</label>
                  <textarea id="note" name="note" required minLength={10} maxLength={500} rows={3} className={input} />
                </div>
                <button className="px-4 py-2 rounded-lg font-semibold bg-primary text-on-primary hover:bg-primary-hover">Send confirmation link</button>
              </form>
            </div>

            <div className="rounded-xl border border-line bg-page p-6">
              <h2 className="text-lg font-semibold text-heading">Recent events</h2>
              {events.length === 0 ? (
                <p className="mt-2 text-sm text-muted">None.</p>
              ) : (
                <ul className="mt-3 space-y-1 text-xs text-body">
                  {events.map((e, n) => (
                    <li key={n}>
                      {when(e.at)} · {e.kind}
                      {e.actor && ` · ${e.actor}`}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}
