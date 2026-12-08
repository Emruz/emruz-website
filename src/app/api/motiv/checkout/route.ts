import { NextResponse } from 'next/server';
import { sameOrigin } from '@/lib/server/api';
import { PLANS, SITE_URL, type Plan } from '@/lib/server/config';
import { motivLifetimeOffer } from '@/lib/server/founder';
import { currentAccount } from '@/lib/server/session';
import { siteSettings } from '@/lib/server/settings';
import { priceId, stripe } from '@/lib/server/stripe';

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
  const session = await stripe().checkout.sessions.create({
    mode: lifetime ? 'payment' : 'subscription',
    line_items: [{ price, quantity: 1 }],
    // Stripe Tax can't be activated in a sandbox; turn sales tax off on /admin/settings there
    automatic_tax: { enabled: settings.stripeAutomaticTax },
    billing_address_collection: 'auto',
    allow_promotion_codes: true,
    // A lifetime checkout is open 31 minutes (Stripe's minimum is 30), not 24 hours, so sessions begun
    // before the places or last day ran out can't be paid long after (#149 review)
    ...(lifetime ? { customer_creation: 'always' as const, expires_at: Math.floor(Date.now() / 1000) + 31 * 60 } : {}),
    ...(account ? { client_reference_id: account.id, customer_email: account.email } : {}),
    metadata: { product: 'motiv', plan },
    ...(lifetime ? {} : { subscription_data: { metadata: { product: 'motiv', plan } } }),
    success_url: `${SITE_URL}/motiv/thanks?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${SITE_URL}/motiv#plans`,
  });
  return NextResponse.redirect(session.url!, 303);
}
