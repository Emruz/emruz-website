import { NextResponse } from 'next/server';
import { clientIp, sameOrigin } from '@/lib/server/api';
import { rateLimit } from '@/lib/server/db';
import { PLANS, SITE_URL, type Plan } from '@/lib/server/config';
import { motivLifetimeOffer, motivLifetimesSold } from '@/lib/server/founder';
import { attachHold, dropHold, holdPlace, holdText, type Hold } from '@/lib/server/lifetime-holds';
import { currentAccount } from '@/lib/server/session';
import { siteSettings } from '@/lib/server/settings';
import { priceId, stripe } from '@/lib/server/stripe';
import { renewalConsent } from '@/lib/server/renewal-core';

/** Lifetime checkouts one visitor (IP) or account may start an hour. */
const LIFETIME_HOLDS_PER_HOUR = 3;

// Buy button on /motiv posts { plan } here; we redirect to Stripe Checkout.
export async function POST(req: Request) {
  if (!sameOrigin(req)) return new NextResponse('Forbidden', { status: 403 });
  const plan = String((await req.formData()).get('plan')) as Plan;
  const settings = await siteSettings();
  if (!settings.motivSalesOpen || !PLANS.includes(plan)) return NextResponse.redirect(new URL('/motiv#plans', SITE_URL), 303);
  // Founder lifetime (#138): stops at its places or after its last day
  // Fails closed: if the count can't be read, the lifetime isn't sold
  if (plan === 'lifetime' && !(await motivLifetimeOffer().catch((e) => (console.error('motiv lifetime count failed', e), null)))?.open) return NextResponse.redirect(new URL('/motiv?lifetime=closed#plans', SITE_URL), 303);
  // Found by Stripe lookup key motiv_<plan> (#87)
  const price = await priceId(plan).catch((e) => (console.error('motiv price lookup failed', e), null));
  if (!price) return NextResponse.redirect(new URL('/motiv#plans', SITE_URL), 303);

  const account = await currentAccount();
  const lifetime = plan === 'lifetime';
  // A place is held for 9 minutes while the buyer pays, so parallel checkouts can't pass the places (#125, sens-4)
  let hold: Hold | null | undefined = null;
  if (lifetime) {
    // Each hold takes a place for 9 minutes, so one visitor can't hold them all (Ship A review, inj-A1)
    const limited = !(await rateLimit(`lifetime-hold:ip:${clientIp(req)}`, LIFETIME_HOLDS_PER_HOUR, 3600)) ||
      (account && !(await rateLimit(`lifetime-hold:account:${account.id}`, LIFETIME_HOLDS_PER_HOUR, 3600)));
    if (limited) return NextResponse.redirect(new URL('/motiv?lifetime=held#plans', SITE_URL), 303);
    hold = await holdPlace('motiv', settings.founder.motiv.places, motivLifetimesSold).catch((e) => (console.error('motiv lifetime hold failed', e), undefined));
    if (hold === undefined) return NextResponse.redirect(new URL('/motiv#plans', SITE_URL), 303);
    if (!hold) return NextResponse.redirect(new URL('/motiv?lifetime=held#plans', SITE_URL), 303);
  }
  const renewal = lifetime ? null : renewalConsent(plan === 'monthly' ? 'month' : 'year', SITE_URL);
  const session = await stripe().checkout.sessions.create({
    mode: lifetime ? 'payment' : 'subscription',
    line_items: [{ price, quantity: 1 }],
    // Stripe Tax can't be activated in a sandbox; turn sales tax off on /admin/settings there
    automatic_tax: { enabled: settings.stripeAutomaticTax },
    billing_address_collection: 'auto',
    allow_promotion_codes: true,
    // A lifetime checkout is open 31 minutes (Stripe's minimum is 30), not 24 hours, so sessions begun
    // before the places or last day ran out can't be paid long after (#149 review)
    // Stripe keeps a session at least 30 minutes; the hold job closes it when the 9-minute hold ends
    ...(lifetime && hold
      ? { customer_creation: 'always' as const, expires_at: Math.floor(Date.now() / 1000) + 31 * 60, custom_text: { submit: { message: holdText(hold.until) } } }
      : {}),
    ...(account ? { client_reference_id: account.id, customer_email: account.email } : {}),
    metadata: { product: 'motiv', plan },
    ...(lifetime ? {} : { subscription_data: { metadata: { product: 'motiv', plan } } }),
    // Express consent to the renewal terms (California automatic renewal law)
    ...(renewal ? { consent_collection: renewal.consent_collection, custom_text: { terms_of_service_acceptance: renewal.termsAcceptance } } : {}),
    success_url: `${SITE_URL}/motiv/thanks?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${SITE_URL}/motiv#plans`,
  }).catch(async (e) => {
    if (hold) await dropHold(hold.id).catch(() => {});
    throw e;
  });
  if (hold) await attachHold(hold.id, session.id);
  return NextResponse.redirect(session.url!, 303);
}
