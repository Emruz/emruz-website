// Automatic renewal disclosures (California Bus. & Prof. Code 17600 et seq., as amended by AB 2863, in force
// 1 July 2025): express consent to the renewal terms at checkout, and an acknowledgment that says how to cancel.
// Pure functions; tests load this file directly.
import 'server-only';

export type RenewalInterval = 'month' | 'year';

/** Where every subscription is cancelled. */
export const CANCEL_PATH = '/motiv/account';

/**
 * Checkout settings for a subscription: Stripe's required terms checkbox, labelled with the renewal terms, so
 * the buyer ticks them before paying. Stripe records the acceptance on the Checkout Session (consent.terms_of_service).
 */
export function renewalConsent(interval: RenewalInterval, siteUrl: string) {
  return {
    consent_collection: { terms_of_service: 'required' as const },
    termsAcceptance: {
      message: `I agree to the [terms of service](${siteUrl}/terms) and that this subscription renews automatically every ${interval} at the price shown, plus any tax, until I cancel. I can cancel any time from my account at ${siteUrl}${CANCEL_PATH}.`,
    },
  };
}

/** The line every subscription acknowledgment email carries: renewal terms and how to cancel. */
export const renewalLine = (interval: RenewalInterval, siteUrl: string) =>
  `Your subscription renews automatically every ${interval} until you cancel. Cancel any time from your account at ${siteUrl}${CANCEL_PATH}; access continues to the end of the period you paid for.`;
