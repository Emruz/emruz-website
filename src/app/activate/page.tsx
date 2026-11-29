import Link from 'next/link';
import { Laptop, CheckCircle2 } from 'lucide-react';
import { DetailHeader, Container } from '@/components';
import { MOTIV_DOWNLOAD_URL } from '@/content/products';
import { findPendingPairing } from '@/lib/server/licensing';
import { normalizeUserCode } from '@/lib/server/lease';
import { planLabel, statusLabel, subscriptionsFor } from '@/lib/server/queries';
import { requireAccount } from '@/lib/server/session';
import { approve, decline, lookupCode } from './actions';

export const metadata = { title: 'Register a computer', robots: { index: false } };

export default async function ActivatePage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string; error?: string; done?: string }>;
}) {
  const sp = await searchParams;
  const code = normalizeUserCode(sp.code);
  const account = await requireAccount(`/activate${code ? `?code=${code}` : ''}`);
  const pairing = code ? await findPendingPairing(code) : null;
  const subs = pairing ? (await subscriptionsFor({ accountId: account.id })).filter((s) => s.usable) : [];

  return (
    <>
      <DetailHeader
        breadcrumbs={[
          { label: 'Home', href: '/' },
          { label: 'Motiv', href: '/motiv' },
          { label: 'Register a computer' },
        ]}
        title="Register a computer"
        summary={`Signed in as ${account.email}. Enter the code Motiv shows to unlock Pro on that computer.`}
      />
      <section className="py-10 md:py-12">
        <Container>
          <div className="max-w-xl">
            {sp.error && (
              <div role="alert" className="mb-6 p-4 bg-danger-surface border border-danger-line text-danger-strong rounded-lg text-sm">
                {sp.error}
              </div>
            )}

            {sp.done === 'approved' && (
              <div className="p-6 rounded-xl bg-success-surface border border-success-line text-success-strong">
                <CheckCircle2 className="w-6 h-6 mb-2" />
                <p className="font-semibold">Approved. Motiv will unlock Pro in a few seconds.</p>
                <p className="text-sm mt-1">You can close this page.</p>
              </div>
            )}
            {sp.done === 'declined' && (
              <p className="p-4 rounded-lg bg-surface border border-line text-body">
                Declined. That computer was not registered.
              </p>
            )}

            {!sp.done && !pairing && (
              <form action={lookupCode} className="space-y-3">
                <label htmlFor="code" className="block text-sm font-semibold text-heading">
                  Code from Motiv
                </label>
                <input
                  id="code"
                  name="code"
                  defaultValue={sp.code || ''}
                  required
                  autoComplete="one-time-code"
                  autoCapitalize="characters"
                  placeholder="XXXX-XXXX"
                  className="w-full max-w-xs px-4 py-3 border border-input rounded-lg text-2xl tracking-widest font-mono uppercase focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary-soft"
                />
                <div>
                  <button className="bg-primary text-on-primary px-6 py-3 rounded-lg font-semibold hover:bg-primary-hover transition-colors">
                    Continue
                  </button>
                </div>
                <p className="text-sm text-muted">
                  In Motiv, open Settings &gt; License and choose Register this computer to get a code.
                </p>
              </form>
            )}

            {!sp.done && !pairing && (
              <div className="mt-10 p-6 rounded-xl border border-line bg-surface">
                <h2 className="font-semibold text-heading mb-3">How to get a code</h2>
                <ol className="list-decimal pl-5 space-y-2 text-body">
                  <li>
                    If Motiv is not on this computer yet,{' '}
                    <Link href={MOTIV_DOWNLOAD_URL} className="text-primary font-semibold">download and install it</Link>.
                  </li>
                  <li>Open Motiv, then <strong>Settings</strong> and <strong>License</strong>.</li>
                  <li>Choose <strong>Register this computer</strong>. Motiv shows a code like ABCD-1234.</li>
                  <li>Enter that code above and choose Continue, then Approve.</li>
                </ol>
                <p className="mt-3 text-sm text-body">
                  Or skip this page: paste the subscription ID from your email (it starts with MOTIV-) into Motiv.
                </p>
              </div>
            )}

            {!sp.done && pairing && (
              <div className="space-y-6">
                <div className="flex items-center gap-4 p-4 rounded-xl border border-line bg-surface">
                  <Laptop className="w-8 h-8 text-muted" />
                  <div>
                    <p className="font-semibold text-heading">{pairing.device_name || 'Unnamed computer'}</p>
                    <p className="text-sm text-muted">
                      {[pairing.os, pairing.app_version && `Motiv ${pairing.app_version}`].filter(Boolean).join(' · ')} ·
                      code <span className="font-mono">{pairing.user_code}</span>
                    </p>
                  </div>
                </div>
                <p className="text-sm text-body">Only approve if this is your computer and you just asked for a code.</p>

                {subs.length === 0 ? (
                  <div className="p-4 rounded-lg border border-warning-line bg-warning-surface text-warning-strong">
                    <p className="font-semibold">No active Motiv subscription on this account.</p>
                    <p className="text-sm mt-1">
                      <Link href="/motiv#plans" className="underline">Get Pro</Link>, or if you bought with a different email,{' '}
                      <Link href="/motiv/account" className="underline">add that email to your account</Link>. The code stays valid
                      for a few minutes.
                    </p>
                  </div>
                ) : (
                  <form action={approve} className="space-y-4">
                    <input type="hidden" name="code" value={pairing.user_code} />
                    <fieldset className="space-y-2">
                      <legend className="text-sm font-semibold text-heading mb-2">Use subscription</legend>
                      {subs.map((s, i) => (
                        <label key={s.id} className="flex items-start gap-3 p-3 rounded-lg border border-line hover:bg-surface cursor-pointer">
                          <input type="radio" name="subscription" value={s.id} defaultChecked={i === 0} className="mt-1" />
                          <span>
                            <span className="block font-semibold text-heading">
                              {planLabel[s.plan]} · <span className="font-mono text-sm">{s.subscription_id}</span>
                            </span>
                            <span className="block text-sm text-muted">
                              {statusLabel(s)} · {s.devices.length} of {s.seats} computers
                            </span>
                          </span>
                        </label>
                      ))}
                    </fieldset>
                    <div className="flex gap-3">
                      <button className="bg-primary text-on-primary px-6 py-3 rounded-lg font-semibold hover:bg-primary-hover transition-colors">
                        Approve
                      </button>
                      <button
                        formAction={decline}
                        className="px-6 py-3 rounded-lg font-semibold border border-input text-heading hover:bg-surface"
                      >
                        Decline
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        </Container>
      </section>
    </>
  );
}
