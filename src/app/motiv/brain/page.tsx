import Link from 'next/link';
import { Container, DetailHeader } from '@/components';
import WaitlistForm from '@/components/WaitlistForm';
import { brainBackup, brainFaq, brainPrivacy, brainTogether, brainWhat } from '@/content/brain';
import { dollars, NOTICE_DAYS } from '@/lib/server/launch/core';
import { publicOfferView, publicUpdates } from '@/lib/server/public-data';
import { founderDay, yearsOfYearly } from '@/lib/server/founder-core';
import { fmtDate } from '@/lib/server/queries';
import { pageMetadata } from '@/lib/metadata';

export const metadata = pageMetadata({
  title: 'Motiv Brain: private memory for your AI tools (coming soon)',
  description:
    'Coming soon: Motiv Brain will give your AI tools a private, local memory of your projects, decisions and people, so you stop re-explaining your context.',
});

export const dynamic = 'force-dynamic';

const PRODUCT = 'motiv-brain';

const RESERVE_ERRORS: Record<string, string> = {
  full: "All founder's places are taken. Join the waiting list below for launch news.",
  not_open: "The founder's offer isn't open. Join the waiting list below to hear about launch.",
  closed: "The founder's offer has closed. Join the waiting list below for launch news.",
  already: "You've already reserved a place with this email, so there's no need to reserve again.",
  limited: 'Too many tries. Please wait an hour and try again.',
  no_price: 'Reservations are paused for a moment. Please try again later.',
  error: 'Something went wrong. Try again in a minute, or use the contact page if it keeps happening.',
};

const flow = [
  { title: 'Your sources', text: 'Notes, files, Motiv meetings (planned), kit projects (planned)' },
  { title: 'Your vault', text: 'Markdown files in git, on your computer' },
  { title: 'Local model and index', text: 'Search and answers with sources and dates' },
  { title: 'Your AI tools', text: 'Through MCP, with your context' },
];

/** Copy with `backticks` shown as code (#168). Commands may be long, so they wrap on a phone. */
function withCode(text: string) {
  return text.split('`').map((part, i) =>
    i % 2 ? (
      <code key={i} className="break-words bg-surface px-1 font-mono text-sm text-heading">
        {part}
      </code>
    ) : (
      part
    ),
  );
}

export default async function BrainPage({ searchParams }: { searchParams: Promise<{ reserve?: string }> }) {
  const { reserve } = await searchParams;
  const [view, posts] = await Promise.all([publicOfferView(PRODUCT).catch(() => null), publicUpdates(PRODUCT).catch(() => [])]);
  const o = view?.offer;
  const showFounder = view && (view.phase === 'open' || view.phase === 'closing');
  // Every lifetime is a founder offer (#138): no regular lifetime, so the founder price is compared to the yearly plan
  const regular = o && o.regular_monthly && o.regular_annual ? `${dollars(o.regular_monthly)} a month or ${dollars(o.regular_annual)} a year` : null;
  const years = o && o.regular_annual ? yearsOfYearly(o.founder_cents, o.regular_annual) : '';
  const expired = view ? view.expired : true;

  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Motiv', href: '/motiv' }, { label: 'Motiv Brain' }]}
        title="Motiv Brain"
        summary="Coming soon: a private memory for your AI tools, so you stop re-explaining who you are and what you're working on."
        primaryCta={{ label: 'Join the waiting list', href: '#join' }}
        secondaryCta={showFounder && view.phase === 'open' && !expired ? { label: "See the founder's offer", href: '#founder' } : undefined}
        sections={[
          { label: 'What it will do', href: '#what' },
          { label: 'Privacy', href: '#privacy' },
          { label: 'Backup', href: '#backup' },
          { label: 'Better together', href: '#together' },
          { label: 'Pricing', href: '#founder' },
          { label: 'FAQ', href: '#faq' },
        ]}
      />

      {/* Status first: nothing here is available yet */}
      <section className="bg-dark text-on-dark">
        <Container className="py-10 md:py-14">
          <p className="mb-4 inline-block rounded-full bg-on-dark/15 px-3 py-1 text-xs font-semibold uppercase tracking-widest">Coming soon</p>
          <h2 className="max-w-3xl text-3xl font-bold leading-tight md:text-4xl">Every new AI chat starts from zero. Yours won&apos;t have to.</h2>
          <p className="mt-4 max-w-2xl text-lg text-on-dark">
            If you use several AI tools a day, you paste the same context into every session and your notes are spread
            across apps. Motiv Brain is being built to remember it for you, privately, on your own computer.
          </p>
        </Container>
      </section>

      <section id="what" className="scroll-mt-20 py-12 md:py-16">
        <Container>
          <h2 className="text-2xl font-bold text-heading md:text-3xl">What it will do</h2>
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
            {brainWhat.map((w) => (
              <div key={w.title} className="rounded-xl border border-line p-6">
                <h3 className="font-semibold text-heading">{w.title}</h3>
                <p className="mt-2 text-body">{w.text}</p>
              </div>
            ))}
          </div>

          <div className="mt-10 rounded-xl border border-line bg-surface p-6">
            <h3 className="font-semibold text-heading">For example: a founder building with AI coding tools</h3>
            <p className="mt-2 text-body">
              Today each coding session starts without the project&apos;s history: why the database was chosen, what the
              last release broke, what the client asked for on Tuesday. With Motiv Brain, the coding tool will ask your vault
              (your memory files) through MCP and start with that context, with sources and dates, instead of you pasting it in again.
            </p>
          </div>

          <h3 className="mt-10 font-semibold text-heading">How it fits together</h3>
          <ol className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-4" aria-label="How Motiv Brain works">
            {flow.map((f, i) => (
              <li key={f.title} className="relative rounded-lg border border-line bg-page p-4">
                <span className="text-xs font-semibold text-primary">Step {i + 1}</span>
                <p className="font-semibold text-heading">{f.title}</p>
                <p className="text-sm text-body">{f.text}</p>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-sm text-body">An optional cloud model will be able to help with heavier work, but will never see content you mark local-only.</p>
        </Container>
      </section>

      <section id="privacy" className="scroll-mt-20 border-y border-line bg-surface py-12 md:py-16">
        <Container>
          <h2 className="text-2xl font-bold text-heading md:text-3xl">Yours, and private</h2>
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
            {brainPrivacy.map((p) => (
              <div key={p.title}>
                <h3 className="font-semibold text-heading">{p.title}</h3>
                <p className="mt-1 text-sm text-body">{p.text}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2">
            <Link href="/privacy#brain" className="text-sm font-semibold text-primary hover:text-primary-hover">Motiv Brain privacy policy →</Link>
            <Link href="/security#brain" className="text-sm font-semibold text-primary hover:text-primary-hover">Security and data →</Link>
            <Link href="/eula#brain" className="text-sm font-semibold text-primary hover:text-primary-hover">License agreement →</Link>
          </div>
        </Container>
      </section>

      <section id="backup" className="scroll-mt-20 border-b border-line py-12 md:py-16">
        <Container>
          <h2 className="text-2xl font-bold text-heading md:text-3xl">Backup and restore</h2>
          <p className="mt-2 max-w-3xl text-body">
            Brain backs up your vault to a git repository you choose, encrypted to your computers and your recovery key. Emruz never holds
            your backup or your keys.
          </p>
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
            {brainBackup.map((b) => (
              <div key={b.title} className="rounded-xl border border-line p-6">
                <h3 className="font-semibold text-heading">{b.title}</h3>
                <p className="mt-2 text-body">{withCode(b.text)}</p>
              </div>
            ))}
          </div>
          <p className="mt-6 text-sm text-body">
            A restore that keeps being refused?{' '}
            <Link href="/contact" className="font-semibold text-primary hover:text-primary-hover">Contact us</Link>.
          </p>
        </Container>
      </section>

      <section id="together" className="scroll-mt-20 py-12 md:py-16">
        <Container>
          <h2 className="text-2xl font-bold text-heading md:text-3xl">Better together</h2>
          <ul className="mt-6 space-y-3">
            {brainTogether.map((t) => (
              <li key={t.name} className="text-body"><span className="font-semibold text-heading">{t.name}:</span> {t.text}</li>
            ))}
          </ul>
          <p className="mt-4 text-sm">
            <Link href="/motiv" className="font-semibold text-primary hover:text-primary-hover">Explore Motiv →</Link>{' '}
            <Link href="/kits" className="ml-4 font-semibold text-primary hover:text-primary-hover">Explore the kits →</Link>
          </p>
        </Container>
      </section>

      <section id="founder" className="scroll-mt-20 border-y border-line bg-surface py-12 md:py-16">
        <Container>
          <h2 className="text-2xl font-bold text-heading md:text-3xl">Pricing</h2>
          <p className="mt-2 text-body">
            Motiv Brain is planned to launch as a desktop app.{regular ? ` After launch: ${regular}, the same as Motiv Pro. Lifetimes are founder offers only.` : ''} Prices in USD; sales tax is added where it applies.
          </p>
          {reserve && Object.hasOwn(RESERVE_ERRORS, reserve) && <p role="alert" className="mt-4 text-sm text-danger-strong">{RESERVE_ERRORS[reserve]}</p>}
          {showFounder && o && (
            <div className="mt-6 max-w-xl rounded-xl border-2 border-primary bg-page p-6">
              <h3 className="text-xl font-bold text-heading">Founder&apos;s lifetime</h3>
              <p className="mt-3">
                <span className="text-4xl font-bold text-heading">{dollars(o.founder_cents)}</span> <span className="text-muted">once</span>
              </p>
              {view.phase === 'open' ? (
                <>
                  <p className="mt-2 text-sm text-body">
                    {years && `About ${years} years of the yearly plan. `}
                    {expired
                      ? 'The founder offer has closed.'
                      : `${view.left} of ${view.terms.places} places left, until ${founderDay(view.terms.until)}. Limited because one person supports the first release.`}
                  </p>
                  <p className="mt-2 text-sm text-body">
                    Reserve with a card today and pay nothing until release. We email you when it&apos;s ready and charge your card {NOTICE_DAYS} days
                    later. The price is locked, and you can cancel at no cost any time before the charge.
                  </p>
                  {expired ? null : view.left > 0 ? (
                    <form action="/api/launch/reserve" method="post" className="mt-5">
                      <input type="hidden" name="product" value={PRODUCT} />
                      <button className="w-full rounded-lg bg-primary px-5 py-2.5 font-semibold text-on-primary hover:bg-primary-hover">Reserve my place</button>
                    </form>
                  ) : (
                    <p className="mt-5 font-semibold text-heading">All places are taken. <a href="#join" className="text-primary underline">Join the waiting list below.</a></p>
                  )}
                </>
              ) : (
                <p className="mt-2 text-sm text-body">The founder&apos;s offer is closed. <a href="#join" className="font-semibold text-primary underline">Join the waiting list</a> to hear when Motiv Brain is ready.</p>
              )}
            </div>
          )}
        </Container>
      </section>

      <section id="join" className="scroll-mt-20 py-12 md:py-16">
        <Container>
          <div className="max-w-xl">
            <h2 className="text-2xl font-bold text-heading md:text-3xl">Join the waiting list</h2>
            <p className="mt-2 text-body">Launch news and occasional updates as we build. Leave any time.</p>
            <WaitlistForm product={PRODUCT} productName="Motiv Brain" source="/motiv/brain" askTools offerBeta />
          </div>
        </Container>
      </section>

      {posts.length > 0 && (
        <section id="updates" className="scroll-mt-20 border-t border-line py-12 md:py-16">
          <Container>
            <h2 className="text-2xl font-bold text-heading md:text-3xl">Updates</h2>
            <div className="mt-6 space-y-8">
              {posts.map((u) => (
                <article key={u.id}>
                  <h3 className="font-semibold text-heading">{u.title}</h3>
                  <p className="text-sm text-muted">{fmtDate(u.sent_at)}</p>
                  <p className="mt-2 whitespace-pre-line text-body">{u.body}</p>
                </article>
              ))}
            </div>
          </Container>
        </section>
      )}

      <section id="faq" className="scroll-mt-20 border-t border-line bg-surface py-12 md:py-16">
        <Container>
          <h2 className="text-2xl font-bold text-heading md:text-3xl">Questions</h2>
          <dl className="mt-6 max-w-3xl space-y-6">
            {brainFaq.map((f) => (
              <div key={f.q}>
                <dt className="font-semibold text-heading">{f.q}</dt>
                <dd className="mt-1 text-body">{f.a}</dd>
              </div>
            ))}
          </dl>
        </Container>
      </section>
    </>
  );
}
