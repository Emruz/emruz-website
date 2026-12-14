import Link from 'next/link';
import DetailHeader from './DetailHeader';
import Container from './Container';

export const LEGAL_PARTY = 'Shahin Pirooz, doing business as Emruz';
/** Where legal pages send people (#114): contracts and legal questions, support, security, general information. */
export const LEGAL_CONTACT = 'legal@emruz.com';
export const SUPPORT_CONTACT = 'support@emruz.com';
export const SECURITY_CONTACT = 'security@emruz.com';
export const INFO_CONTACT = 'info@emruz.com';
export const COPYRIGHT_YEAR = 2026;
export const WHITEDOG_LEGAL_URL = 'https://www.whitedogcyber.com/legal';

const related = [
  { label: 'Privacy policy', href: '/privacy' },
  { label: 'Terms of service', href: '/terms' },
  { label: 'Motiv privacy policy', href: '/motiv/privacy' },
  { label: 'Motiv license agreement (EULA)', href: '/motiv/eula' },
  { label: 'Motiv security and data sheet', href: '/motiv/security' },
  { label: 'Kits security and data statement', href: '/kits/security' },
];

interface Props {
  title: string;
  summary: string;
  updated: string;
  path: string;
  parent?: { label: string; href: string };
  children: React.ReactNode;
}

/** Shared layout for the legal pages: compact header, readable column, related links. */
export default function LegalPage({ title, summary, updated, path, parent, children }: Props) {
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, ...(parent ? [parent] : []), { label: title }]}
        title={title}
        summary={summary}
      />
      <section className="py-10 md:py-12">
        <Container>
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_16rem] gap-10">
            <article className="legal max-w-3xl text-body leading-relaxed">
              <p className="text-sm text-muted">Last updated: {updated}</p>
              {children}
            </article>
            <aside className="lg:sticky lg:top-24 self-start">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted mb-3">Legal</h2>
              <ul className="space-y-2 text-sm">
                {related.map((r) => (
                  <li key={r.href}>
                    {r.href === path ? (
                      <span className="font-semibold text-heading">{r.label}</span>
                    ) : (
                      <Link href={r.href} className="text-primary hover:text-primary-hover">
                        {r.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
              <p className="mt-6 text-sm text-muted">
                Managed security services resold from WhiteDog Cyber:{' '}
                <a href={WHITEDOG_LEGAL_URL} className="text-primary">WhiteDog Cyber terms</a>
              </p>
              <p className="mt-3 text-sm text-muted">
                Questions: <a href={`mailto:${LEGAL_CONTACT}`} className="text-primary">{LEGAL_CONTACT}</a>
              </p>
            </aside>
          </div>
        </Container>
      </section>
    </>
  );
}
