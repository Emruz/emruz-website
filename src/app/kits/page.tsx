import Link from 'next/link';
import { Check, Plug, RefreshCw, ShieldCheck } from 'lucide-react';
import { DetailHeader, Container, ConnectGuide, WorksWith } from '@/components';
import {
  BUNDLE_PACK, buyLabel, FREE_KIT_NAME, FREE_KIT_SUMMARY, KIT_PASS_NAME, KIT_PASS_ONCE_NOTE, kitOffers, kitResults, KITS_GUARANTEE, KITS_NAME, KITS_SUMMARY, LEAD_PACK, lifetimeTerms, type KitOffer,
} from '@/content/kits';
import { SITE_URL } from '@/lib/server/config';
import { currentBundle } from '@/lib/server/kits/content';
import { publicKitsLifetime } from '@/lib/server/public-data';
import { founderDay, founderLeft, yearsOfYearly } from '@/lib/server/founder-core';
import { canBuy, holding, LIFETIME_PACK, type Holding, type KitPlan } from '@/lib/server/kits/sales-core';
import { entitlementsFor } from '@/lib/server/kits/store';
import { currentAccount } from '@/lib/server/session';
import { siteSettings } from '@/lib/server/settings';
import { signInHref } from '@/lib/signin-next';
import { pageMetadata } from '@/lib/metadata';

export const metadata = pageMetadata({
  title: `${KITS_NAME}: Claude skills that check your work before it ships`,
  description:
    'Claude skills that test your work and review its security before it ships: the Release, Founder, Marketing and Product Kits. Start free and connect over MCP in a few minutes.',
  absolute: true,
});

const notices: Record<string, string> = {
  owned: 'You already have the latest release of that kit. Find it in your account under Kits.',
  unknown_pack: "That kit isn't on sale. Choose one of the kits below.",
  unavailable: "That option isn't available right now. Please try again later.",
  lifetime_closed: 'The founder lifetime has closed. You can still buy the Kit Pass once or subscribe below.',
  lifetime_held: 'Every founder lifetime place left is held by someone checking out. Places free up within 9 minutes if they don\'t pay, so try again shortly.',
  impersonating: "You're viewing as another account. Switch back to your own account to buy.",
};

async function loadState() {
  const account = await currentAccount();
  let latest: string | null = null;
  const counts = new Map<string, { total: number; free: number }>();
  // Free skills per pack, from access.yml in the release manifest (#139)
  const freeSkills = new Map<string, string[]>();
  try {
    const b = await currentBundle();
    latest = b.ref;
    for (const i of b.manifest.items) {
      if (i.type !== 'skill') continue;
      for (const key of [i.pack, 'all']) {
        const c = counts.get(key) ?? { total: 0, free: 0 };
        c.total++;
        if (i.access === 'free') c.free++;
        counts.set(key, c);
      }
      if (i.access === 'free') freeSkills.set(i.pack, [...(freeSkills.get(i.pack) ?? []), i.name]);
    }
  } catch {
    /* page still shows the offers */
  }
  const ents = account && latest ? await entitlementsFor(account.id) : [];
  const life = await publicKitsLifetime().catch(() => ({ open: false, sold: 0, cap: 0, until: '' }));
  // An account that already has lifetime (or an open staff grant of the bundle) is not offered it
  const lifetimeForMe = life.open && (!latest || canBuy(LIFETIME_PACK, 'lifetime', ents, latest, [], true).ok);
  return { account, latest, counts, freeSkills, ents, life, lifetimeForMe };
}


/** Pack logos, copied from emruz-kits assets/packs into public/kits (#81). */
const logoFor = (pack: string) => `/kits/${pack}.svg`;

/** Decorative: the kit name always sits next to it. */
function PackLogo({ offer, size }: { offer: KitOffer; size: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={logoFor(offer.pack)} alt="" width={size} height={size} className="flex-shrink-0 rounded-[22%] shadow-sm" />;
}

function BuyButton({ offer, plan, primary }: { offer: KitOffer; plan: KitPlan; primary?: boolean }) {
  // Posts with the price list form (BuyForm); Stripe Checkout asks what made them buy now (#86).
  // The visible name says which kit and plan, so every button has a unique name (#115).
  return (
    <button
      form={BUY_FORM}
      name="offer"
      value={`${offer.pack}:${plan}`}
      className={
        primary
          ? 'min-h-11 bg-primary text-on-primary px-4 rounded-lg text-sm font-semibold hover:bg-primary-hover transition-colors'
          : 'min-h-11 border border-primary text-primary px-4 rounded-lg text-sm font-semibold hover:bg-surface-tint transition-colors'
      }
    >
      {buyLabel(offer, plan)}
    </button>
  );
}

/** Price list: one form when sales are open, so every buy button posts its offer. Stripe Checkout asks what made them buy now (#86). */
const BUY_FORM = 'kits-buy';

function BuyForm({ open, children }: { open: boolean; children: React.ReactNode }) {
  if (!open) return <div>{children}</div>;
  return <form id={BUY_FORM} action="/api/kits/checkout" method="post">{children}</form>;
}

function PriceRow({ price, period, children }: { price: number; period: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <p>
        <span className="text-2xl font-bold text-heading">${price}</span> <span className="text-sm text-muted whitespace-nowrap">{period}</span>
      </p>
      {children}
    </div>
  );
}

interface Lifetime { price: number; left: number; cap: number; until: string; apps: number }

/** The two ways to buy the Kit Pass outright, side by side with the difference in one line each (#115). */
function BundleChoices({ offer, lifetime, latest, open }: { offer: KitOffer; lifetime: Lifetime; latest: string | null; open: boolean }) {
  const choice = 'flex flex-col rounded-lg border border-line p-4';
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className={`${choice} border-2 border-primary`}>
        <p className="font-semibold text-heading">Lifetime</p>
        <p className="mt-1"><span className="text-2xl font-bold text-heading">${lifetime.price}</span> <span className="text-sm text-muted">once</span></p>
        <p className="mt-1 text-sm text-body">{KIT_PASS_ONCE_NOTE} Every release of every pack while Emruz offers the kits.</p>
        <ul className="mt-2 space-y-1 text-sm text-body">
          {lifetimeTerms(lifetime.apps).map((t) => (
            <li key={t} className="flex gap-2">
              <Check className="w-4 h-4 text-primary flex-shrink-0 mt-0.5" />
              {t}
            </li>
          ))}
        </ul>
        <p className="mt-1 text-xs text-muted">
          About {yearsOfYearly(lifetime.price, offer.prices.year)} years of the annual plan. Founder offer: {lifetime.left} of {lifetime.cap} places left, until {founderDay(lifetime.until)}.
        </p>
        {open && <div className="mt-auto pt-3"><BuyButton offer={offer} plan="lifetime" primary /></div>}
      </div>
      <div className={choice}>
        <p className="font-semibold text-heading">This release</p>
        <p className="mt-1"><span className="text-2xl font-bold text-heading">${offer.prices.once}</span> <span className="text-sm text-muted">once</span></p>
        <p className="mt-1 text-sm text-body">
          {KIT_PASS_ONCE_NOTE} Keeps {latest ? `release ${latest}` : 'the current release'}; subscribe to get later ones.
        </p>
        {open && <div className="mt-auto pt-3"><BuyButton offer={offer} plan="once" /></div>}
      </div>
    </div>
  );
}

function OfferCard({
  offer, count, free, have, open, lead, wide, lifetime, latest,
}: {
  offer: KitOffer;
  count?: { total: number; free: number };
  /** Names of this pack's free skills, part of the Free Kit (#139). */
  free?: string[];
  have: Holding | null;
  open: boolean;
  lead?: boolean;
  /** Full width with prices beside the description, like the lead card (the bundle, #81). */
  wide?: boolean;
  /** Kit Pass only, while the founder lifetime is open for this account. */
  lifetime?: Lifetime | null;
  latest?: string | null;
}) {
  // Only the bundle spreads across the row; the four kits sit two by two (#91)
  const split = wide;
  const p = offer.prices;
  const owned = have?.state === 'latest';
  return (
    <div id={`kit-${offer.pack}`} className={`scroll-mt-20 flex flex-col rounded-xl border bg-page p-6 ${lead ? 'border-2 border-primary' : 'border-line'} ${split ? 'md:grid md:grid-cols-2 md:gap-10 md:p-8' : ''}`}>
      <div>
        <div className="flex items-center gap-4">
          <PackLogo offer={offer} size={split ? 72 : 56} />
          <div>
            {lead && <p className="text-sm font-semibold uppercase tracking-wide text-primary">Start here</p>}
            <h3 className={`${split ? 'text-2xl' : 'text-xl'} font-bold text-heading`}>{offer.name}</h3>
            {count && (
              <p className="text-sm text-muted">
                {count.total} skills{count.free ? `, ${count.free} of them free` : ''}
              </p>
            )}
          </div>
        </div>
        <p className="mt-3 text-body">{offer.summary}</p>
        {free && free.length > 0 && (
          <p className="mt-3 text-sm text-body">
            <span className="font-semibold text-heading">In the {FREE_KIT_NAME}:</span> {free.join(', ')}
          </p>
        )}
        <ul className="mt-4 space-y-1.5 text-sm text-body">
          {offer.covers.map((c) => (
            <li key={c} className="flex gap-2">
              <Check className="w-4 h-4 text-primary flex-shrink-0 mt-0.5" />
              {c}
            </li>
          ))}
        </ul>
      </div>
      <div className={`mt-auto pt-6 space-y-4 ${split ? 'md:mt-0 md:pt-0 md:self-center' : ''}`}>
        {owned ? (
          <p role="status" className="rounded-lg bg-success-surface text-success-strong text-sm font-semibold px-4 py-3">
            You have the latest release. <Link href="/account#kits" className="underline">See your kits</Link>
          </p>
        ) : (
          <>
            {lifetime ? (
              <BundleChoices offer={offer} lifetime={lifetime} latest={latest ?? null} open={open} />
            ) : (
              <>
                <PriceRow price={p.once} period="once">
                  {open && <BuyButton offer={offer} plan="once" primary />}
                </PriceRow>
                {offer.pack === BUNDLE_PACK && <p className="-mt-2 text-sm text-body">{KIT_PASS_ONCE_NOTE}</p>}
              </>
            )}
            {lifetime && <p className="text-sm font-semibold text-heading">Or subscribe and always get the latest release</p>}
            <PriceRow price={p.month} period="a month">
              {open && <BuyButton offer={offer} plan="month" />}
            </PriceRow>
            <PriceRow price={p.year} period="a year">
              {open && <BuyButton offer={offer} plan="year" />}
            </PriceRow>
            {have?.state === 'held' && (
              <p className="text-sm text-body">
                You have release {have.ref}.{have.own ? ' Buy again or subscribe to get the latest.' : ' Your Kit Pass covers this kit up to that release.'}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default async function KitsPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  const { account, latest, counts, freeSkills, ents, life, lifetimeForMe } = await loadState();
  const settings = await siteSettings();
  const open = settings.kitsSalesOpen;
  const lead = kitOffers.find((o) => o.pack === LEAD_PACK);
  const bundle = kitOffers.find((o) => o.pack === BUNDLE_PACK);
  const addOns = kitOffers.filter((o) => o !== lead && o !== bundle);
  const kits = [lead, ...addOns].filter((o): o is KitOffer => !!o);
  // The founder lifetime sits in the all-kits card next to the one-time price (#115)
  const lifetime = bundle?.prices.lifetime && lifetimeForMe && life.until
    ? { price: bundle.prices.lifetime, left: founderLeft(life.cap, life.sold), cap: life.cap, until: life.until, apps: settings.kitsLifetimeApps }
    : null;
  const card = (o: KitOffer, isLead = false, wide = false) => (
    <OfferCard
      key={o.pack}
      offer={o}
      lead={isLead}
      wide={wide}
      count={counts.get(o.pack)}
      free={o.pack === BUNDLE_PACK ? undefined : freeSkills.get(o.pack)}
      have={account && latest ? holding(o.pack, ents, latest) : null}
      open={open}
      lifetime={o.pack === BUNDLE_PACK ? lifetime : null}
      latest={latest}
    />
  );
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Kits' }]}
        title={KITS_NAME}
        summary={KITS_SUMMARY}
        primaryCta={{ label: 'Start free', href: '#connect' }}
        secondaryCta={open ? { label: 'See prices', href: '#pricing' } : { label: 'Get notified at launch', href: '/contact?topic=kits' }}
        sections={[
          { label: 'Overview', href: '#overview' },
          { label: 'Connect', href: '#connect' },
          { label: 'Prices', href: '#pricing' },
          ...(kitResults.length ? [{ label: 'Results', href: '#results' }] : []),
          { label: 'Security', href: '/security#kits' },
          { label: 'Questions', href: '#faq' },
        ]}
      />

      <section id="overview" className="scroll-mt-20 bg-dark text-on-dark">
        <Container className="py-10 md:py-14 grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-10 items-center">
          <div className="max-w-2xl">
            <p className="inline-block text-xs font-semibold uppercase tracking-widest bg-on-dark/15 rounded-full px-3 py-1 mb-4">
              {latest ? `Release ${latest} · ` : ''}Works with Claude over MCP
            </p>
            <h2 className="text-3xl md:text-4xl font-bold leading-tight">Skills that make Claude check the work before it ships</h2>
            <p className="mt-4 text-lg text-on-dark">
              Four kits: the Release Kit for tests, security and launch checks, plus the Founder, Marketing and Product Kits. Start with
              the {FREE_KIT_NAME}, then buy the kits you need or the {KIT_PASS_NAME}: every kit, including packs added later.
            </p>
          </div>
          <div className="flex flex-col rounded-xl bg-on-dark/10 p-5 ring-1 ring-on-dark/20 lg:w-80">
            <p className="text-xs font-semibold uppercase tracking-widest text-on-dark">Start free</p>
            <h3 className="mt-1 text-lg font-bold">{FREE_KIT_NAME}</h3>
            <p className="mt-1 text-sm text-on-dark">{FREE_KIT_SUMMARY} Each kit below lists its free skills.</p>
            <a href="#connect" className="mt-4 inline-flex min-h-11 items-center justify-center rounded-lg bg-page px-4 font-semibold text-primary hover:bg-surface-tint">
              Connect in a few minutes
            </a>
          </div>
        </Container>
      </section>

      <section id="how" className="scroll-mt-20 py-12 md:py-16">
        <Container>
          <h2 className="text-2xl md:text-3xl font-bold text-heading mb-8">How it works</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <div className="w-10 h-10 rounded-lg bg-surface-tint text-primary flex items-center justify-center mb-3">
                <Plug className="w-5 h-5" />
              </div>
              <h3 className="font-semibold text-heading">Connect once</h3>
              <p className="mt-1 text-sm text-body">
                Add the kits to Claude or another app that supports MCP, the standard AI tools use to connect to other apps. Sign in with your
                Emruz account. No files to copy.
              </p>
            </div>
            <div>
              <div className="w-10 h-10 rounded-lg bg-surface-tint text-primary flex items-center justify-center mb-3">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="font-semibold text-heading">Free to start</h3>
              <p className="mt-1 text-sm text-body">
                The {FREE_KIT_NAME} is 2 to 3 skills from every kit, free with any Emruz account. The rest of each kit is paid. If a
                free account asks for a paid skill, the app says which kit has it.
              </p>
            </div>
            <div>
              <div className="w-10 h-10 rounded-lg bg-surface-tint text-primary flex items-center justify-center mb-3">
                <RefreshCw className="w-5 h-5" />
              </div>
              <h3 className="font-semibold text-heading">Buy once or subscribe</h3>
              <p className="mt-1 text-sm text-body">
                Buy a kit once and keep the release you bought. Or subscribe and always get the latest release; subscribers can
                switch kits or move to the {KIT_PASS_NAME} from their account.
              </p>
            </div>
          </div>
        </Container>
      </section>

      <section id="connect" className="scroll-mt-20 py-12 md:py-16 bg-surface border-y border-line">
        <Container>
          <h2 className="text-2xl md:text-3xl font-bold text-heading">Connect your app</h2>
          <p className="mt-2 mb-6 text-body">
            {account ? (
              <>You&apos;re signed in. Use the same account when your app asks. <Link href="/account#kits" className="font-semibold text-primary underline">See your kits</Link></>
            ) : (
              <>You need a free Emruz account. <Link href={signInHref('/kits#connect')} className="font-semibold text-primary underline">Sign in or create one</Link>, then follow the steps for your app.</>
            )}
          </p>
          <ConnectGuide siteUrl={SITE_URL} />
        </Container>
      </section>

      <section id="pricing" className="scroll-mt-20 py-12 md:py-16">
        <Container>
          <h2 className="text-2xl md:text-3xl font-bold text-heading">Prices</h2>
          <p className="mt-2 text-body mb-6">
            Per person, in USD. Every kit costs the same. Subscriptions renew each month or year until you cancel. Sales tax or VAT is added at checkout where it applies. {KITS_GUARANTEE}
            {latest ? ` Current release: ${latest}.` : ''}
            {!open && ' Available at launch.'}
          </p>
          {notice && Object.hasOwn(notices, notice) && (
            <p role="status" className="mb-6 rounded-lg bg-warning-surface text-warning-strong text-sm font-semibold px-4 py-3">{notices[notice]}</p>
          )}
          <BuyForm open={open}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">{kits.map((o) => card(o, o === lead))}</div>
            {bundle && (
              <div id="bundle" className="mt-10 scroll-mt-20">
                {card(bundle, false, true)}
              </div>
            )}
          </BuyForm>
          {open && (
            <p className="mt-4 text-sm text-muted">
              {account ? '' : "You'll be asked to sign in first, so the kit is linked to the account you connect with. "}
              By buying, you agree to the <Link href="/terms#kits" className="underline">kits terms</Link> in our terms of service and
              the <Link href="/eula#kits" className="underline">kits license</Link>.
            </p>
          )}
          <p className="mt-4 text-sm text-body">
            Buying for a company? Read how the kits server signs you in and handles data in the{' '}
            <Link href="/security#kits" className="font-semibold text-primary underline">security and data page</Link>, and the kits
            license in the <Link href="/eula#kits" className="font-semibold text-primary underline">license agreement</Link>.
          </p>
        </Container>
      </section>

      {kitResults.length > 0 && (
        <section id="results" className="scroll-mt-20 py-12 md:py-16">
          <Container>
            <h2 className="text-2xl md:text-3xl font-bold text-heading mb-6">Results</h2>
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {kitResults.map((r) => (
                <li key={`${r.customer}-${r.pack}`} className="rounded-xl border border-line p-6">
                  <p className="text-heading">{r.outcome}</p>
                  <p className="mt-3 text-sm text-body">
                    {r.customer} · {kitOffers.find((o) => o.pack === r.pack)?.name ?? r.pack} ·{' '}
                    <a href={r.source} className="underline" rel="noopener noreferrer" target="_blank">Source</a>
                  </p>
                </li>
              ))}
            </ul>
          </Container>
        </section>
      )}

      {/* Motiv, Motiv Brain and the kits share one account (#115) */}
      <WorksWith current="kits" />

      <section id="faq" className="scroll-mt-20 py-12 md:py-16">
        <Container>
          <h2 className="text-2xl md:text-3xl font-bold text-heading mb-6">Questions</h2>
          <dl className="space-y-5 max-w-3xl">
            <div>
              <dt className="font-semibold text-heading">What does a one-time purchase include?</dt>
              <dd className="mt-1 text-body">
                The kit as of the release you bought, with no renewal. To get newer releases, subscribe monthly or yearly. If Emruz ever
                stops offering the kits, you get 12 months&apos; notice and a download of every release you own.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-heading">What is the founder lifetime?</dt>
              <dd className="mt-1 text-body">
                While it&apos;s open, you can buy the Kit Pass once and get every release of every pack, including packs added later, for as long as Emruz
                offers the kits. It is for one person, with up to {settings.kitsLifetimeApps} connected apps at a time; disconnect one from your
                account to connect another. Support is by email and this website, on a best-effort basis. If Emruz ever stops offering the
                kits, you get 12 months&apos; notice and a download of every release you own; you keep running what you have, support ends and
                there is no refund. It&apos;s a founder offer: limited places, and it closes on the date shown or when the places run out,
                whichever comes first. If you already subscribe, cancel your subscription from your account after you buy.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-heading">Can I move from one kit to the {KIT_PASS_NAME}?</dt>
              <dd className="mt-1 text-body">
                If you subscribe, switch plans from <Link href="/account#kits" className="underline">your account</Link>: you pay or are
                credited the difference for the rest of the period. A one-time kit purchase doesn&apos;t count toward the Kit Pass, which is
                bought at its full price.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-heading">What happens if I cancel a subscription?</dt>
              <dd className="mt-1 text-body">Access continues to the end of the period you paid for, then the kit stops working. Free skills keep working.</dd>
            </div>
            <div>
              <dt className="font-semibold text-heading">Refunds</dt>
              <dd className="mt-1 text-body">
                Every purchase has a 14-day money-back guarantee: if you&apos;re not satisfied, you get a full refund within 14 days of
                buying. <Link href="/contact?topic=kits" className="underline">Contact us</Link> to ask
                for one; access ends when it is refunded. The full <Link href="/terms#kits" className="underline">kits terms</Link> cover
                purchases, subscriptions, the lifetime offer, refunds and end of service.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-heading">Can my security team review it?</dt>
              <dd className="mt-1 text-body">
                Yes. The <Link href="/security#kits" className="underline">security and data page</Link> covers sign-in, what apps can
                do, token lifetimes, what is stored, the audit log, rate limits and hosting.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-heading">What support comes with the {FREE_KIT_NAME}?</dt>
              <dd className="mt-1 text-body">
                {FREE_KIT_NAME} users get help from the connect steps on this page, the{' '}
                <Link href="/security#kits" className="underline">security and data page</Link> and the skill instructions themselves. Email
                support is for paying customers.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-heading">Can my team use one purchase?</dt>
              <dd className="mt-1 text-body">Each purchase is for one person, so each team member buys their own.</dd>
            </div>
          </dl>
        </Container>
      </section>
    </>
  );
}
