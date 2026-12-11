import Link from 'next/link';
import { MOTIV_DOWNLOAD_URL } from '@/content/products';
import { Laptop } from 'lucide-react';
import { DetailHeader, Container } from '@/components';
import { db } from '@/lib/server/db';
import { PROVIDERS, providerConfigured, providerLabel } from '@/lib/server/oauth';
import { fmtDate, planLabel, statusLabel, subscriptionsFor } from '@/lib/server/queries';
import { REVOKE_CUSTOMER_TEXT, type RevokeCategory } from '@/lib/server/revocation';
import { isAdmin, requireAccount } from '@/lib/server/session';
import { removeDevice, unlinkIdentity } from './actions';
import KitsSection from './KitsSection';

export const metadata = { title: 'Your Motiv account', robots: { index: false } };

const claimMessages: Record<string, string> = {
  sent: 'Check that inbox for a confirmation link.',
  done: 'Email added. Purchases made with it now show below.',
  invalid: 'Enter a valid email address.',
  failed: 'We could not send the email. Please try again shortly.',
};

const providerNames: Record<string, string> = { ...providerLabel, email: 'Email link' };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ claim?: string; removed?: string; app?: string }> }) {
  const sp = await searchParams;
  const account = await requireAccount('/motiv/account');
  const subs = await subscriptionsFor({ accountId: account.id });
  const identities = await db()<{ id: string; provider: string; email: string | null }[]>`
    select id, provider, email from identities where account_id = ${account.id} order by linked_at`;
  const linkable = PROVIDERS.filter((p) => providerConfigured(p) && !identities.some((i) => i.provider === p));

  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Motiv', href: '/motiv' }, { label: 'Your account' }]}
        title="Your Motiv account"
        summary={`Signed in as ${account.email}.`}
        sections={[
          { label: 'Subscriptions', href: '#subscriptions' },
          { label: 'Sign-in methods', href: '#signin' },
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
        </Container>
      </section>

      <section id="signin" className="py-10 md:py-12 bg-surface border-y border-line scroll-mt-20">
        <Container>
          <h2 className="text-2xl font-bold text-heading mb-4">Sign-in methods</h2>
          <ul className="divide-y divide-line max-w-xl">
            {identities.map((i) => (
              <li key={i.id} className="flex items-center justify-between py-3">
                <span>
                  <span className="font-medium text-heading">{providerNames[i.provider] ?? i.provider}</span>
                  {i.email && <span className="text-sm text-muted"> · {i.email}</span>}
                </span>
                {identities.length > 1 && (
                  <form action={unlinkIdentity}>
                    <input type="hidden" name="identity" value={i.id} />
                    <button className="text-sm font-semibold text-body hover:text-danger-strong">Unlink</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
          {linkable.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-3">
              {linkable.map((p) => (
                <a
                  key={p}
                  href={`/auth/${p}?link=1&next=/motiv/account%23signin`}
                  className="px-4 py-2 rounded-lg font-semibold border border-input bg-page text-heading hover:bg-surface-strong"
                >
                  Link {providerLabel[p]}
                </a>
              ))}
            </div>
          )}
          <form action="/auth/signout" method="post" className="mt-6">
            <button className="text-sm font-semibold text-body hover:text-heading">Sign out</button>
          </form>
          {isAdmin(account) && (
            <p className="mt-4 text-sm">
              <Link href="/admin/motiv" className="text-primary font-semibold">Motiv admin →</Link>
            </p>
          )}
        </Container>
      </section>

      <KitsSection accountId={account.id} readOnly={!!account.impersonatedBy} revoked={sp.app === 'revoked'} />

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
            <input type="hidden" name="next" value="/motiv/account" />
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
