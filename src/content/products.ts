import { kitOffers } from './kits';
import { ASSISTANT_NAME } from '../lib/brand';

/** GitHub release page: every file, checksums and older versions */
export const MOTIV_RELEASES_URL = 'https://github.com/Emruz/motiv-releases/releases/';
/** Download page that picks the right installer for the visitor's computer */
export const MOTIV_DOWNLOAD_URL = '/motiv/download';

export interface Product {
  slug: string;
  name: string;
  href: string;
  tagline: string;
  description: string;
  platforms: string;
  status: 'Coming soon' | 'Available';
}

export const products: Product[] = [
  {
    slug: 'motiv',
    name: 'Motiv',
    href: '/motiv',
    tagline: 'Record, transcribe and summarize your meetings on your own computer.',
    description:
      'A private AI meeting assistant. Records Teams, Zoom and Google Meet calls, transcribes them on your computer, and turns them into summaries, action items and answers.',
    platforms: 'macOS, Windows and Linux',
    status: 'Available',
  },
];

export const motivFree = [
  'Record any meeting from your microphone and system audio',
  'Local transcription with Whisper or Parakeet',
  'AI summaries using a local model or the cloud provider you choose',
  'Built-in templates, including M&A Meeting and Weekly Scrum',
  'Continue recording: add to a meeting after a break or a crash',
  'Search across all meetings',
  'Copy summaries as rich text or Markdown, or send by email',
  'Import Meetily meetings',
];

export const motivPremium: { title: string; description: string }[] = [
  { title: 'Assistant', description: 'Ask questions about one meeting or all of them, with chat history, memory and links to the meetings it used.' },
  { title: 'Action items', description: 'Owners, due dates, decisions, highlights and open questions as a checklist.' },
  { title: 'Speaker identification', description: 'Who said what, on your computer. Name speakers from the invite, the Teams transcript or a .vtt or .srt file, and recognize them next time with opt-in voiceprints.' },
  { title: 'Meeting awareness', description: 'Notices Teams, Zoom and Google Meet calls, including Meet in a browser tab, offers to record, and stops when the call ends.' },
  { title: 'Calendars', description: 'Apple Calendar on macOS plus multiple Microsoft 365 and Google accounts. Recordings are named after the meeting, with invitees.' },
  { title: 'Names and terms', description: 'Correct spellings of names and jargon in transcripts and summaries.' },
  { title: 'Automatic cleanup', description: 'Remove old recording audio by age or total size.' },
  { title: 'Custom templates', description: 'Create and edit your own summary templates, and remove the built-in ones you don\'t use.' },
  { title: 'Markers', description: 'Mark points while recording, such as a change of topic, with a click or a shortcut.' },
  { title: 'Trim, split and merge', description: 'Trim a recording to the meeting, split one recording into several meetings at your markers, or merge two recordings of the same meeting.' },
  { title: 'Import and retranscribe', description: 'Import audio files and retranscribe meetings.' },
];

/**
 * Approved Motiv privacy cards (#131). `leaseDays` is the Lease length site setting, so the offline
 * period matches the leases emruz.com issues (#133).
 */
export function motivPrivacy(leaseDays: number) {
  return [
    { title: 'Audio stays on your computer', description: 'Recording and transcription happen locally. Recordings and voiceprints never leave your computer.' },
    { title: 'You choose the AI', description: 'With a local model, your meetings stay on your computer. With a cloud provider such as Anthropic or OpenAI, transcript text, participant names and your Assistant questions go only to the provider you pick.' },
    { title: 'No usage tracking', description: `No analytics. Motiv Pro checks in with emruz.com once a day, sending only your subscription ID, a random device ID, the app version and your OS. It keeps working offline for up to ${leaseDays} days.` },
    { title: 'Read-only access', description: 'Calendar access is read-only. Voiceprints are opt-in, stored on your computer and can be deleted.' },
  ];
}

/** Motiv Pro plans, shown on /motiv and as "price from" on home (#113). Must match the Stripe prices. */
export const motivPlans = [
  { plan: 'monthly', name: 'Monthly', usd: 9, price: '$9', period: 'a month', note: 'Renews every month until you cancel. Cancel any time.' },
  { plan: 'annual', name: 'Annual', recommended: true, usd: 99, price: '$99', period: 'a year', note: 'Renews every year until you cancel. Cancel any time. One month free compared with monthly.' },
  { plan: 'lifetime', name: 'Founder lifetime', usd: 299, price: '$299', period: 'one time', note: 'One payment. Pro never expires and keeps working after support ends. Updates while Emruz offers Motiv.' },
] as const;

/** Lowest one-time kit price, for "from" lines. */
export const kitsFromUsd = Math.min(...kitOffers.map((k) => k.prices.once));

/** The three software products on home (#113). Prices come from motivPlans and kitOffers, never typed here. */
export interface SoftwareProduct {
  slug: 'motiv' | 'motiv-brain' | 'kits';
  name: string;
  /** Product page; null until it exists (the card then shows Coming soon and a waitlist). */
  href: string | null;
  value: string;
  price: string;
  linkLabel: string;
  /** Not released yet: the card shows Coming soon (#114). */
  comingSoon?: boolean;
  /** Real product screenshot in public/home/, fixed size. Optional until one exists. */
  screenshot?: { src: string; width: number; height: number; alt: string };
}

export const softwareProducts: SoftwareProduct[] = [
  {
    slug: 'motiv',
    name: 'Motiv',
    href: '/motiv',
    value: 'Records and transcribes your meetings on your own computer, then turns them into summaries and action items.',
    price: `Free to start. Pro from $${motivPlans[0].usd} a month.`,
    linkLabel: 'See Motiv',
    screenshot: {
      src: '/home/motiv.png',
      width: 1329,
      height: 700,
      alt: `Motiv showing a recorded meeting: the transcript, the AI summary with attendees and a progress summary, and ${ASSISTANT_NAME} answering a question about the meeting.`,
    },
  },
  {
    slug: 'motiv-brain',
    name: 'Motiv Brain',
    href: '/motiv/brain',
    comingSoon: true,
    value: 'Private, local memory for your AI tools, so you can stop re-explaining your context.',
    price: "Join the waiting list, or reserve a founder's place.",
    linkLabel: 'See Motiv Brain',
  },
  {
    slug: 'kits',
    name: 'Emruz kits',
    href: '/kits',
    value: 'Claude skills that check releases, validate a business, build decks and help you make technical decisions on evidence.',
    price: `Free Kit to start. Kits from $${kitsFromUsd}, or the Kit Pass for all of them.`,
    linkLabel: 'See the kits',
    screenshot: {
      src: '/home/kits.png',
      width: 1546,
      height: 740,
      alt: 'The Product Kit in Claude running an architecture panel: it picks the reviewer roles, researches the options, then reports that all five reviewers chose one option and security vetoed another.',
    },
  },
];

/** Status on the /products overview (#186). Labels approved by the owner, 2026-12-14 (PM panel products-overview). */
export type OverviewStatus = 'available' | 'founder' | 'not-released';

export const OVERVIEW_STATUS_LABEL: Record<OverviewStatus, string> = {
  available: 'Available',
  founder: 'Founder reservations open',
  'not-released': 'Not released yet',
};

/** Contact link for Partner Workbench interest: the topic lands in the message and its email subject. */
export const WORKBENCH_CONTACT_HREF = '/contact?topic=Partner%20Workbench';

export interface OverviewProduct {
  slug: 'motiv' | 'motiv-brain' | 'kits' | 'suite' | 'workbench';
  name: string;
  /** The product's own page; Partner Workbench opens its section on /products until it has a page. */
  href: string;
  linkLabel: string;
  value: string;
  audience: string;
  /** Extra line from the product's own page */
  note?: string;
  /** Price line, only for products on sale (from motivPlans and kitOffers) */
  price?: string;
  /** Founder reservation link, shown while the founder offer is open */
  reserveHref?: string;
}

const softwareBySlug = (slug: SoftwareProduct['slug']) => softwareProducts.find((p) => p.slug === slug)!;

/** Every Emruz product on /products (#186), in this order. Managed security is a service, not listed here. */
export const overviewProducts: OverviewProduct[] = [
  {
    slug: 'motiv',
    name: 'Motiv',
    href: '/motiv',
    linkLabel: 'See Motiv',
    value: softwareBySlug('motiv').value,
    audience: 'For people on client calls who want their meetings recorded and summarized on their own computer.',
    price: softwareBySlug('motiv').price,
  },
  {
    slug: 'motiv-brain',
    name: 'Motiv Brain',
    href: '/motiv/brain',
    linkLabel: 'See Motiv Brain',
    value: softwareBySlug('motiv-brain').value,
    audience: "For people who use AI tools every day and keep re-explaining who they are and what they're working on.",
    note: 'Planned as a desktop app. A small group is testing the command-line version.',
    reserveHref: '/motiv/brain#founder',
  },
  {
    slug: 'kits',
    name: 'Emruz kits',
    href: '/kits',
    linkLabel: 'See the kits',
    value: softwareBySlug('kits').value,
    audience: 'For founders and developers building with AI coding tools.',
    price: softwareBySlug('kits').price,
  },
  {
    slug: 'suite',
    name: 'Emruz Suite',
    href: '/suite',
    linkLabel: 'See Emruz Suite',
    value: 'Motiv Pro, Motiv Brain and the Emruz Kit Pass in one purchase.',
    audience: 'For one person who wants all of them.',
    reserveHref: '/suite#founder',
  },
  {
    slug: 'workbench',
    name: 'Partner Workbench',
    href: '/products#workbench',
    linkLabel: 'About Partner Workbench',
    value:
      'Plan the assessment, collect answers and evidence, score maturity against NIST CSF 2.0, and produce the report in one place.',
    audience: 'For security consultants and service providers who run assessments for their clients.',
  },
];

/** What the overview needs to know about sales and founder offers right now. */
export interface OverviewState {
  suiteOnSale: boolean;
  brainFounderOpen: boolean;
  suiteFounderOpen: boolean;
}

/**
 * A product's status on /products. Brain and the Suite follow the same founder offer and sales setting their own
 * pages read, so the overview changes with them, without a deploy.
 */
export function overviewStatus(slug: OverviewProduct['slug'], s: OverviewState): OverviewStatus {
  switch (slug) {
    case 'motiv':
    case 'kits':
      return 'available';
    case 'suite':
      return s.suiteOnSale ? 'available' : s.suiteFounderOpen ? 'founder' : 'not-released';
    case 'motiv-brain':
      return s.brainFounderOpen ? 'founder' : 'not-released';
    case 'workbench':
      return 'not-released';
  }
}
