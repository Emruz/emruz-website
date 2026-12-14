export interface NavLink {
  label: string;
  href: string;
  description?: string;
  /** Small print under the description */
  note?: string;
  /** Draw a divider line above this item */
  divider?: boolean;
  /** Show as a sub-item of the entry above */
  indent?: boolean;
}

export interface NavGroup {
  label: string;
  href: string;
  children?: NavLink[];
  /** First link in the panel, for the group's own page */
  overview?: NavLink;
}

// Software first, then the business offer (#113). The business menu keeps every /services URL.
// Self-Assessment is a plain link in the business menu, not a filled header button (#141).
export const mainNav: NavGroup[] = [
  { label: 'Motiv', href: '/motiv' },
  { label: 'Kits', href: '/kits' },
  {
    label: 'For businesses',
    href: '/services',
    children: [
      { label: 'vCISO & Leadership', href: '/services/vciso', description: 'Fractional security leadership and board reporting' },
      { label: 'GRC Program', href: '/services/grc', description: 'Compliance grounded in NIST, ISO, SOC 2 and CMMC' },
      { label: 'Security & Compliance', href: '/services/security', description: 'Security programs and operations' },
      { label: 'Cloud Strategy & Security', href: '/services/cloud', description: 'Secure, cost-effective cloud architecture' },
      { label: 'Data Science & Analytics', href: '/services/data-science', description: 'Threat hunting, anomaly detection, risk models' },
      { label: 'AI Advisory & Enablement', href: '/services/ai', description: 'AI strategy, governance and team enablement' },
      {
        label: 'Managed Security',
        href: '/services/managed-security/compare',
        description: 'EDR, MDR, XDR, ΔDR and individual services, resold from WhiteDog Cyber.',
        divider: true,
      },
      { label: 'Assessments', href: '/assessments', description: 'Security, cloud and AI diagnostics with a clear roadmap' },
      { label: 'Self-Assessment', href: '/assessments/self', indent: true },
    ],
    overview: { label: 'All services', href: '/services' },
  },
  { label: 'About', href: '/about' },
  { label: 'Insights', href: '/insights' },
  { label: 'Contact', href: '/contact' },
];

/** Every page in the menus plus a few more, for the search on the not-found and error pages (#116). */
export function sitePages(): NavLink[] {
  const extra: NavLink[] = [
    { label: 'Download Motiv', href: '/motiv/download' },
    { label: 'Motiv Brain', href: '/motiv/brain' },
    { label: 'Emruz Suite', href: '/suite' },
    { label: 'Motiv security and data', href: '/motiv/security' },
    { label: 'Kits security and data', href: '/kits/security' },
    { label: 'Your account', href: '/account' },
    { label: 'Your profile', href: '/profile' },
    { label: 'Sign in', href: '/signin' },
    { label: 'Privacy policy', href: '/privacy' },
    { label: 'Terms of service', href: '/terms' },
  ];
  const all = [
    { label: 'Home', href: '/' },
    ...mainNav.flatMap((g) => [{ label: g.label, href: g.href, description: g.overview?.label }, ...(g.children ?? [])]),
    ...extra,
  ];
  const seen = new Set<string>();
  return all.filter((p) => !seen.has(p.href) && seen.add(p.href));
}

/** Pages whose words all appear in the label, description or path, ignoring case. */
export function findPages(pages: NavLink[], query: string): NavLink[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return pages.filter((p) => {
    const text = `${p.label} ${p.description ?? ''} ${p.href}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}
