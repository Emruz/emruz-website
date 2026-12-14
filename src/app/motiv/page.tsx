import Link from 'next/link';
import { Check, Lock, Cpu, EyeOff, CalendarCheck } from 'lucide-react';
import { DetailHeader, Container, WorksWith } from '@/components';
import { MOTIV_DOWNLOAD_URL, motivFree, motivPlans, motivPremium, motivPrivacy } from '@/content/products';
import { siteSettings } from '@/lib/server/settings';
import { publicMotivLifetime } from '@/lib/server/public-data';
import { founderDay, yearsOfYearly } from '@/lib/server/founder-core';
import { pageMetadata } from '@/lib/metadata';

export const metadata = pageMetadata({
  title: 'Motiv: private AI meeting assistant',
  description:
    'Motiv records your meetings, transcribes them on your own computer and turns them into summaries, action items and answers. For macOS, Windows and Linux.',
});

const privacyIcons = [Lock, Cpu, EyeOff, CalendarCheck];

const plans = motivPlans;

const annualUsd = motivPlans.find((p) => p.plan === 'annual')!.usd;

export default async function MotivPage({ searchParams }: { searchParams: Promise<{ lifetime?: string }> }) {
  const { lifetime: notice } = await searchParams;
  const { motivSalesOpen: salesOpen, motivLeaseDays: leaseDays } = await siteSettings();
  // Founder lifetime (#138): places left and last day; closed when either runs out
  const founder = await publicMotivLifetime().catch(() => null);
  const privacy = motivPrivacy(leaseDays);
  return (
    <>
      <DetailHeader
        breadcrumbs={[
          { label: 'Home', href: '/' },
          { label: 'Motiv' },
        ]}
        title="Motiv"
        summary="Record, transcribe and summarize your meetings on your own computer."
        primaryCta={salesOpen ? { label: 'Get Pro', href: '#plans' } : { label: 'Get notified at launch', href: '/contact?topic=motiv' }}
        secondaryCta={salesOpen ? { label: 'Download Motiv', href: MOTIV_DOWNLOAD_URL } : { label: 'Open your account', href: '/account' }}
        sections={[
          { label: 'Overview', href: '#overview' },
          { label: 'Privacy', href: '#privacy' },
          { label: 'Free and Pro', href: '#features' },
          { label: 'Plans', href: '#plans' },
          { label: 'Questions', href: '#faq' },
        ]}
      />

      {/* Overview */}
      <section id="overview" className="scroll-mt-20 bg-dark text-on-dark">
        <Container className="py-10 md:py-14 grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-10 items-center">
          <div className="max-w-2xl">
            <p className="inline-block text-xs font-semibold uppercase tracking-widest bg-on-dark/15 rounded-full px-3 py-1 mb-4">
              {salesOpen ? 'Now available' : 'Coming soon'} · macOS, Windows and Linux
            </p>
            <h2 className="text-3xl md:text-4xl font-bold leading-tight">
              Meeting notes without sending your audio to anyone&apos;s cloud.
            </h2>
            <p className="mt-4 text-lg text-on-dark">
              Motiv records Teams, Zoom and Google Meet calls, transcribes them on your own computer and turns them
              into summaries, action items and answers you can ask for in plain language. Built for consultants,
              managers, salespeople and anyone in regulated or confidential work.
            </p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/motiv/motiv-logo.svg" alt="Motiv logo" width={192} height={192} className="hidden lg:block w-48 h-48 drop-shadow-xl" />
        </Container>
      </section>

      {/* Privacy */}
      <section id="privacy" className="scroll-mt-20 py-12 md:py-16">
        <Container>
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-8">
            <h2 className="text-2xl md:text-3xl font-bold text-heading">Private by default</h2>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              <Link href="/privacy#motiv" className="text-sm font-semibold text-primary hover:text-primary-hover">Read the Motiv privacy policy →</Link>
              <Link href="/security#motiv" className="text-sm font-semibold text-primary hover:text-primary-hover">Security and data sheet →</Link>
              <Link href="/eula#motiv" className="text-sm font-semibold text-primary hover:text-primary-hover">License agreement →</Link>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {privacy.map((item, i) => {
              const Icon = privacyIcons[i];
              return (
                <div key={item.title}>
                  <div className="w-10 h-10 rounded-lg bg-surface-tint text-primary flex items-center justify-center mb-3">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-semibold text-heading">{item.title}</h3>
                  <p className="mt-1 text-sm text-body">{item.description}</p>
                </div>
              );
            })}
          </div>
        </Container>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-20 py-12 md:py-16 bg-surface border-y border-line">
        <Container>
          <h2 className="text-2xl md:text-3xl font-bold text-heading mb-8">Free and Pro</h2>
          <div className="grid grid-cols-1 lg:grid-cols-[2fr_3fr] gap-6">
            <div className="bg-page rounded-xl border border-line p-6">
              <h3 className="text-xl font-bold text-heading">Free</h3>
              <p className="text-sm text-muted mb-4">Everything you need to record and summarize.</p>
              <ul className="space-y-2">
                {motivFree.map((f) => (
                  <li key={f} className="flex gap-2 text-body">
                    <Check className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
                    {f}
                  </li>
                ))}
              </ul>
            </div>
            <div className="bg-page rounded-xl border-2 border-primary p-6">
              <h3 className="text-xl font-bold text-heading">Pro</h3>
              <p className="text-sm text-muted mb-4">Everything in Free, plus:</p>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
                {motivPremium.map((f) => (
                  <div key={f.title}>
                    <dt className="font-semibold text-heading">{f.title}</dt>
                    <dd className="text-sm text-body">{f.description}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </Container>
      </section>

      {/* Motiv, Motiv Brain and the kits share one account (#115) */}
      <WorksWith current="motiv" />

      {/* Plans */}
      <section id="plans" className="scroll-mt-20 py-12 md:py-16">
        <Container>
          <h2 className="text-2xl md:text-3xl font-bold text-heading">Pro plans</h2>
          <p className="mt-2 text-body mb-8">Prices in USD. Sales tax or VAT is added at checkout where it applies.{!salesOpen && ' Available when Motiv launches.'}</p>
          {notice === 'closed' && <p role="alert" className="-mt-4 mb-6 text-sm text-danger-strong">The founder lifetime has closed. Monthly and annual plans are still available.</p>}
          {notice === 'held' && <p role="alert" className="-mt-4 mb-6 text-sm text-danger-strong">Every founder lifetime place left is held by someone checking out. Places free up within 9 minutes if they don&apos;t pay, so try again shortly.</p>}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {plans.map((plan) => (
              <div key={plan.name} className={`flex flex-col rounded-xl p-6 ${'recommended' in plan ? 'border-2 border-primary' : 'border border-line'}`}>
                <h3 className="flex flex-wrap items-center gap-2 text-xl font-bold text-heading">
                  {plan.name}
                  {'recommended' in plan && <span className="rounded-full bg-surface-tint px-2.5 py-0.5 text-xs font-semibold text-primary">Recommended</span>}
                </h3>
                <p className="mt-4">
                  <span className="text-4xl font-bold text-heading">{plan.price}</span>{' '}
                  <span className="text-muted">{plan.period}</span>
                </p>
                <p className="mt-2 text-sm text-body">{plan.note}</p>
                {plan.plan === 'lifetime' && (
                  <p className="mt-2 text-xs text-muted">
                    About {yearsOfYearly(plan.usd, annualUsd)} years of the annual plan.
                    {founder && (founder.open
                      ? ` Founder offer: ${founder.left} of ${founder.places} places left, until ${founderDay(founder.until)}.`
                      : ' The founder offer has closed.')}
                  </p>
                )}
                {salesOpen && (plan.plan !== 'lifetime' || founder?.open) && (
                  <form action="/api/motiv/checkout" method="post" className="mt-auto pt-5">
                    <input type="hidden" name="plan" value={plan.plan} />
                    <button
                      className={
                        'recommended' in plan
                          ? 'w-full min-h-11 bg-primary text-on-primary px-5 rounded-lg font-semibold hover:bg-primary-hover transition-colors'
                          : 'w-full min-h-11 border border-primary text-primary px-5 rounded-lg font-semibold hover:bg-surface-tint transition-colors'
                      }
                    >
                      Buy {plan.name}
                    </button>
                  </form>
                )}
              </div>
            ))}
          </div>
          {salesOpen && (
            <p className="mt-4 text-sm text-muted">
              By buying, you agree to the <Link href="/terms" className="underline">terms of service</Link> and the{' '}
              <Link href="/eula#motiv" className="underline">Motiv license agreement</Link>.
            </p>
          )}
          <p className="mt-6 text-sm text-muted">
            Register a computer by signing in on emruz.com and entering the code Motiv shows you, or by pasting your
            subscription ID. Manage billing and devices from{' '}
            <Link href="/account" className="underline">your account</Link>.
          </p>
          {!salesOpen && (
            <Link
              href="/contact?topic=motiv"
              className="mt-6 inline-block bg-primary text-on-primary px-6 py-3 rounded-lg font-semibold hover:bg-primary-hover transition-colors"
            >
              Get notified at launch
            </Link>
          )}
        </Container>
      </section>
      {/* Questions (#133) */}
      <section id="faq" className="scroll-mt-20 py-12 md:py-16 bg-surface border-t border-line">
        <Container>
          <h2 className="text-2xl md:text-3xl font-bold text-heading mb-6">Questions</h2>
          <dl className="space-y-5 max-w-3xl">
            <div>
              <dt className="font-semibold text-heading">Does my meeting audio leave my computer?</dt>
              <dd className="mt-1 text-body">
                No. Recording, transcription and speaker identification run on your computer, and Motiv sends no audio to any service.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-heading">What does a cloud AI provider receive?</dt>
              <dd className="mt-1 text-body">
                Only if you pick one: the transcript text, participant names and your Assistant questions, plus with Pro your meeting notes
                and the invitation text. With the built-in engine or Ollama on your computer, summaries and answers stay on your computer.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-heading">Can my security team review it?</dt>
              <dd className="mt-1 text-body">
                Yes. The <Link href="/security#motiv" className="underline">security and data sheet</Link> lists every connection Motiv
                makes, what each one sends, what is stored where and how to turn each one off. The{' '}
                <Link href="/privacy#motiv" className="underline">Motiv privacy policy</Link> covers the same ground in full.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-heading">Does Motiv work offline?</dt>
              <dd className="mt-1 text-body">
                Recording, transcription and local summaries work offline once the models are downloaded. Monthly and annual Pro keep
                working for up to {leaseDays} days without a check-in; Lifetime keeps working offline.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-heading">What happens if I cancel Pro?</dt>
              <dd className="mt-1 text-body">
                Pro stays on until the end of the period you paid for. Free features and your meetings keep working. You can ask for a full
                refund within 14 days of your first purchase of a plan; the <Link href="/terms" className="underline">terms of service</Link>{' '}
                have the details.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-heading">Which computers does it run on?</dt>
              <dd className="mt-1 text-body">
                macOS (Apple Silicon and Intel), Windows and Linux. Get it from the{' '}
                <Link href="/motiv/download" className="underline">download page</Link>.
              </dd>
            </div>
          </dl>
        </Container>
      </section>
    </>
  );
}
