import { NextResponse } from 'next/server';
import { sameOrigin } from '@/lib/server/api';
import { rateLimitCheck } from '@/lib/server/db';
import { SITE_URL } from '@/lib/server/config';
import { currentAccount } from '@/lib/server/session';
import { siteSettings } from '@/lib/server/settings';
import { stripe } from '@/lib/server/stripe';
import { hasLiveSuite, suitePriceId } from '@/lib/server/suite';
import { isSuiteCheckoutPlan } from '@/lib/server/suite-core';
import { renewalConsent } from '@/lib/server/renewal-core';

const back = (q = '') => NextResponse.redirect(new URL(`/suite${q}#plans`, SITE_URL), 303);

// Subscribe buttons on /suite post { plan } here; we redirect to Stripe Checkout (#140).
// The founder lifetime is a reservation (/api/launch/reserve), not a checkout.
export async function POST(req: Request) {
  if (!sameOrigin(req)) return new NextResponse('Forbidden', { status: 403 });
  const settings = await siteSettings();
  const plan = String((await req.formData()).get('plan') || '');
  if (!settings.suiteSalesOpen || !isSuiteCheckoutPlan(plan)) return back();

  // The kits are used through the account's MCP sign-in, so a suite belongs to an account
  const account = await currentAccount();
  if (!account) return NextResponse.redirect(new URL('/signin?next=%2Fsuite%23plans', SITE_URL), 303);
  if (account.impersonatedBy) return back('?notice=impersonating');
  if (!(await rateLimitCheck(`suite-checkout:${account.id}`, 20, 3600)).ok) return back('?notice=unavailable');

  try {
    if (await hasLiveSuite(account.id)) return back('?notice=owned');
    // Found by Stripe lookup key suite_<plan>; a missing or wrong price turns checkout off
    const price = await suitePriceId(plan);
    if (!price) return back('?notice=unavailable');
    // Express consent to the renewal terms (California automatic renewal law)
    const renewal = renewalConsent(plan === 'monthly' ? 'month' : 'year', SITE_URL);
    const session = await stripe().checkout.sessions.create({
      mode: 'subscription',
      consent_collection: renewal.consent_collection,
      custom_text: { terms_of_service_acceptance: renewal.termsAcceptance },
      line_items: [{ price, quantity: 1 }],
      // Stripe Tax can't be activated in a sandbox; turn sales tax off on /admin/settings there
      automatic_tax: { enabled: settings.stripeAutomaticTax },
      billing_address_collection: 'auto',
      allow_promotion_codes: true,
      client_reference_id: account.id,
      customer_email: account.email,
      metadata: { product: 'suite', plan },
      subscription_data: { metadata: { product: 'suite', plan } },
      success_url: `${SITE_URL}/suite/thanks`,
      cancel_url: `${SITE_URL}/suite#plans`,
    });
    return NextResponse.redirect(session.url!, 303);
  } catch (e) {
    console.error('suite checkout failed', e);
    return back('?notice=unavailable');
  }
}
