import { ASSISTANT_NAME } from '@/lib/brand';

// One Privacy, one EULA and one Security document, each with a section per Emruz product (#184).
// Shared text appears once per document; product text lives in its section.

export type LegalDoc = 'privacy' | 'eula' | 'security';

/** The product sections every legal document has, in this order. */
export const LEGAL_SECTIONS = [
  { id: 'motiv', label: 'Motiv' },
  { id: 'brain', label: 'Motiv Brain' },
  { id: 'kits', label: 'Emruz kits' },
  { id: 'chat', label: `${ASSISTANT_NAME} chat` },
  { id: 'workbench', label: 'Partner Workbench' },
] as const;

export type LegalSectionId = (typeof LEGAL_SECTIONS)[number]['id'];

/** Where each legal document lives. */
export const LEGAL_PATHS: Record<LegalDoc, string> = {
  privacy: '/privacy',
  eula: '/eula',
  security: '/security',
};

/** A product's section of a legal document, for links from product pages. */
export const legalHref = (doc: LegalDoc, section: LegalSectionId) => `${LEGAL_PATHS[doc]}#${section}`;

/** The Legal menu on every legal page (#184). The WhiteDog Cyber and legal@ lines follow it. */
export const LEGAL_MENU = [
  { label: 'Privacy policy', href: '/privacy' },
  { label: 'Terms of service', href: '/terms' },
  { label: 'License agreement (EULA)', href: '/eula' },
  { label: 'Security and data', href: '/security' },
  { label: 'Privacy requests', href: '/privacy/request' },
  { label: 'Cookie settings', href: '/cookies' },
];

/** The footer legal row: Privacy (CalOPPA), Terms, and Cookie settings (consent withdrawal). */
export const FOOTER_LEGAL = [
  { label: 'Privacy', href: '/privacy' },
  { label: 'Terms', href: '/terms' },
  { label: 'Cookie settings', href: '/cookies' },
];

/** Old per-product pages and the section they moved to. next.config.ts answers 308 for each. */
export const LEGACY_LEGAL_REDIRECTS = [
  { source: '/motiv/privacy', destination: legalHref('privacy', 'motiv') },
  { source: '/motiv/eula', destination: legalHref('eula', 'motiv') },
  { source: '/motiv/security', destination: legalHref('security', 'motiv') },
  { source: '/kits/security', destination: legalHref('security', 'kits') },
];
