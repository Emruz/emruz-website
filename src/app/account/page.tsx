import Link from 'next/link';
import { MOTIV_DOWNLOAD_URL } from '@/content/products';
import { Laptop } from 'lucide-react';
import { DetailHeader, Container } from '@/components';
import { fmtDate, planLabel, statusLabel, subscriptionsFor } from '@/lib/server/queries';
import { REVOKE_CUSTOMER_TEXT, type RevokeCategory } from '@/lib/server/revocation';
import { isAdmin, requireAccount } from '@/lib/server/session';
import { removeDevice } from './actions';
import KitsSection from './KitsSection';

export const metadata = { title: 'Your account', robots: { index: false } };

const claimMessages: Record<string, string> = {
  sent: 'Check that inbox for a confirmation link.',
  done: 'Email added. Purchases made with it now show below.',
  invalid: 'Enter a valid email address.',
  failed: 'We could not send the email. Please try again shortly.',
};

/**
 * Your account (#180): what this person bought. Motiv Pro and Emruz Suite subscriptions with their computers,
 * the kits, billing, and purchases made with another email. Everything about the person (sign-in, email
 * addresses, connected apps, data) is on /profile.
 */
export default async function AccountPage({ searchParams }: { searchParams: Promise<{ claim?: string; removed?: string }> }) {
  const sp = await searchParams;
  const account = await requireAccount('/account');
  const subs = await subscriptionsFor({ accountId: account.id });

  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Your account' }]}
        title="Your account"
        summary={`What you bought with Emruz: subscriptions, computers, kits and billing. Signed in as ${account.email}.`}
        sections={[
          { label: 'Subscriptions', href: '#subscriptions' },
          { label: 'Emruz kits', href: '#kits' },
          { label: 'Find a purchase', href: '#claim' },
        ]}
      />

      <section id="subscriptions" className="py-10 md:py-12 scroll-mt-20">
        <Container>
          <h2 className="text-2xl font-bold text-heading mb-4">Subscriptions</h2>
          {sp.removed && <p className="mb-4 text-sm text-success-strong">Computer removed. That seat is free.</p>}
          {subs.length === 0 ? (
            <p className="text-body">
              No Motiv subscriptions on this account yet.{' '}
              <Link href="/motiv#plans" className="text-primary font-semibold">See plans</Link> or{' '}
              <a href="#claim" className="text-primary font-semibold">find a purchase made with another email</a>.
            </p>
          ) : (
            <div className="space-y-6">
              {subs.map((s) => (
                <article key={s.id} className={`rounded-xl border border-line p-5 md:p-6 ${s.usable ? 'bg-page' : 'bg-surface-strong'}`}>
                  <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                    <div>
                      <h3 className="text-xl font-bold text-heading">
                        {s.edition === 'suite' ? 'Emruz Suite (Motiv Pro and Motiv Brain)' : 'Motiv Pro'} · {planLabel[s.plan]}
                        {s.complimentary && <span className="ml-2 text-xs font-semibold text-primary bg-surface-tint px-2 py-0.5 rounded-full">Complimentary</span>}
                      </h3>
                      <p className={`text-sm mt-1 ${s.usable ? 'text-body' : 'text-danger-strong'}`}>{statusLabel(s)}</p>
                      {s.status === 'revoked' && s.revoke_category && (
                        <p className="text-sm mt-1 text-body">{REVOKE_CUSTOMER_TEXT[s.revoke_category as RevokeCategory] ?? 'Ended.'}</p>
                      )}
                      <p className="mt-3 text-sm text-muted">Subscription ID</p>
                      <p className="font-mono text-lg text-heading select-all">{s.subscription_id}</p>
                    </div>
                    {s.stripe_customer_id && (
                      <form action="/api/motiv/portal" method="post">
                        <input type="hidden" name="subscription" value={s.id} />
                        <button className="px-4 py-2 rounded-lg font-semibold border border-input text-heading hover:bg-surface whitespace-nowrap">
                          Billing &amp; receipts
                        </button>
                      </form>
                    )}
                  </div>

                  <h4 className="mt-6 text-sm font-semibold uppercase tracking-wider text-muted">
                    Computers ({s.devices.length} of {s.seats})
                  </h4>
                  {s.devices.length === 0 ? (
                    <p className="mt-2 text-sm text-body">
                      None yet. In Motiv, open Settings &gt; License and choose Register this computer.
                    </p>
                  ) : (
                    <ul className="mt-2 divide-y divide-line">
                      {s.devices.map((d) => (
                        <li key={d.device_id} className="flex items-center justify-between gap-4 py-3">
                          <div className="flex items-center gap-3">
                            <Laptop className="w-5 h-5 text-muted" />
                            <div>
                              <p className="font-medium text-heading">{d.device_name || 'Unnamed computer'}</p>
                              <p className="text-xs text-muted">
                                {[d.os, d.app_version && `Motiv ${d.app_version}`, d.last_checkin && `last seen ${fmtDate(d.last_checkin)}`]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            </div>
                          </div>
                          <form action={removeDevice}>
                            <input type="hidden" name="subscription" value={s.id} />
                            <input type="hidden" name="device" value={d.device_id} />
                            <button className="text-sm font-semibold text-danger-strong hover:text-danger-strong">Remove</button>
                          </form>
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              ))}
            </div>
          )}
          <p className="mt-6 text-sm text-muted">
            <Link href={MOTIV_DOWNLOAD_URL} className="text-primary font-semibold">Download Motiv</Link> for macOS, Windows or Linux. Questions? <Link href="/contact?topic=motiv" className="text-primary">Contact us</Link>.
          </p>
          <p className="mt-2 text-sm text-muted">
            Sign-in methods, email addresses, connected apps and your data are on{' '}
            <Link href="/profile" className="text-primary font-semibold">your profile</Link>.
            {isAdmin(account) && (
              <>
                {' '}
                <Link href="/admin/motiv" className="text-primary font-semibold">Motiv admin →</Link>
              </>
            )}
          </p>
        </Container>
      </section>

      <KitsSection accountId={account.id} readOnly={!!account.impersonatedBy} />

      <section id="claim" className="py-10 md:py-12 scroll-mt-20">
        <Container>
          <h2 className="text-2xl font-bold text-heading mb-2">Find a purchase made with another email</h2>
          <p className="text-body mb-4 max-w-2xl">
            If you bought Motiv with a different address (for example, you sign in with Apple&apos;s Hide My Email), enter it
            here. We&apos;ll send a link to that address; opening it adds the email and its purchases to this account.
          </p>
          {sp.claim && <p className="mb-4 text-sm font-semibold text-heading">{claimMessages[sp.claim]}</p>}
          <form action="/auth/email" method="post" className="flex flex-col sm:flex-row gap-3 max-w-xl">
            <input type="hidden" name="purpose" value="claim" />
            <input type="hidden" name="next" value="/account" />
            <label htmlFor="claim-email" className="sr-only">Purchase email</label>
            <input
              id="claim-email"
              name="email"
              type="email"
              required
              placeholder="purchase@example.com"
              className="flex-1 px-4 py-3 border border-input rounded-lg focus:border-primary focus:ring-2 focus:ring-primary-soft"
            />
            <button className="bg-primary text-on-primary px-5 py-3 rounded-lg font-semibold hover:bg-primary-hover transition-colors whitespace-nowrap">
              Send link
            </button>
          </form>
        </Container>
      </section>
    </>
  );
}
