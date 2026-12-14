import type { NextConfig } from "next";

// Security finding E2. The Content-Security-Policy is set per request with a nonce in src/proxy.ts.
const baseHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), browsing-topics=()',
  },
];
const securityHeaders = [...baseHeaders, { key: 'X-Frame-Options', value: 'DENY' }];

// The site's public address, fixed at build time. Netlify only sets CONTEXT and
// DEPLOY_PRIME_URL during the build; at run time a deploy preview only sees URL
// (the production address), so sign-in callbacks and email links on previews
// pointed at production.
const buildSiteUrl =
  process.env.SITE_URL ||
  (process.env.CONTEXT && process.env.CONTEXT !== 'production' ? process.env.DEPLOY_PRIME_URL : undefined) ||
  process.env.URL ||
  '';

// Identifies this build, so the chat bot re-reads page text after each deploy (#93).
const buildId = process.env.COMMIT_REF || process.env.DEPLOY_ID || String(Date.now());

const nextConfig: NextConfig = {
  poweredByHeader: false,
  env: { EMRUZ_BUILD_SITE_URL: buildSiteUrl, EMRUZ_BUILD_ID: buildId },
  // The chat's meaning model (#104): loaded from node_modules at run time, with the model files
  serverExternalPackages: ['@huggingface/transformers', 'onnxruntime-node'],
  outputFileTracingIncludes: {
    '/*': ['./models/Xenova/all-MiniLM-L6-v2/**/*'],
  },
  // Only the Linux x64 runtime runs on Netlify; leave the other platforms and the browser build out
  outputFileTracingExcludes: {
    '/*': [
      './node_modules/onnxruntime-node/bin/napi-v*/darwin/**',
      './node_modules/onnxruntime-node/bin/napi-v*/win32/**',
      './node_modules/onnxruntime-node/bin/napi-v*/linux/arm64/**',
      './node_modules/onnxruntime-web/**',
    ],
  },
  async headers() {
    return [
      // Every page but the chat embed (#99), which other sites frame. Its frame-ancestors is in src/proxy.ts.
      { source: '/((?!chat/embed$).*)', headers: securityHeaders },
      { source: '/chat/embed', headers: baseHeaders },
    ];
  },
  async redirects() {
    return [
      // Motiv's "Get Premium" button opens /motiv/pricing
      { source: "/motiv/pricing", destination: "/motiv#plans", permanent: false },
      // /products is the overview of Emruz's own products again (#186); its old 308 to /services is gone.
      // #183: managed security pages are services resold from WhiteDog Cyber, so they moved from /products to
      // /services/managed-security. Every old path (compare and each family or service) answers 308.
      // The /products overview's own link preview images (opengraph-image, twitter-image) are not old paths (#186).
      { source: "/products/:path((?!opengraph-image|twitter-image)[^/]+)", destination: "/services/managed-security/:path", permanent: true },
      // No overview page yet: the section opens on Compare. Temporary, so a page can take this path later.
      { source: "/services/managed-security", destination: "/services/managed-security/compare", permanent: false },
      // #180: account management moved to /account. Installed Motiv builds open /motiv/account (MANAGE_URL);
      // remove this once every tester runs a Motiv release with Emruz/motiv#118
      { source: "/motiv/account", destination: "/account", permanent: false },
      // #184: one Privacy, one EULA and one Security document with a section per product. The old per-product
      // pages answer 308 to their section (LEGACY_LEGAL_REDIRECTS in src/content/legal.ts; the test keeps them equal).
      { source: "/motiv/privacy", destination: "/privacy#motiv", permanent: true },
      { source: "/motiv/eula", destination: "/eula#motiv", permanent: true },
      { source: "/motiv/security", destination: "/security#motiv", permanent: true },
      { source: "/kits/security", destination: "/security#kits", permanent: true },
    ];
  },
};

export default nextConfig;
