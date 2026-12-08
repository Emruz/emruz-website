/**
 * Content Security Policy for every page (security finding E2), built per request by src/proxy.ts.
 * Kept free of Next imports so tests can call it.
 */
export function buildCsp({ nonce, isDev, embed }: { nonce: string; isDev: boolean; embed: boolean }): string {
  return [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? ` 'unsafe-eval'` : ''}`,
    // The Next dev tools overlay adds <style> tags without the nonce (#136). A nonce makes
    // browsers ignore 'unsafe-inline', so dev drops the nonce here. Production keeps it.
    isDev ? `style-src 'self' 'unsafe-inline'` : `style-src 'self' 'nonce-${nonce}'`,
    // React style={} props render as style attributes
    `style-src-attr 'unsafe-inline'`,
    `img-src 'self' blob: data:`,
    `font-src 'self'`,
    `connect-src 'self'${isDev ? ' ws:' : ''}`,
    `frame-src 'none'`,
    `object-src 'none'`,
    `base-uri 'self'`,
    // Checkout and the billing portal are form posts that redirect to Stripe.
    // Sign-in with Microsoft, Google and Apple starts from plain links (GET), which form-action does not cover.
    `form-action 'self' https://checkout.stripe.com https://billing.stripe.com`,
    embed ? `frame-ancestors *` : `frame-ancestors 'none'`,
    ...(isDev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');
}
