import Link from 'next/link';
import { LEGAL_MENU, LEGAL_SECTIONS } from '@/content/legal';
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


interface Props {
  title: string;
  summary: string;
  updated: string;
  path: string;
  parent?: { label: string; href: string };
  /** Show the product section links (#184) under the date. */
  sections?: boolean;
  children: React.ReactNode;
}

/** Shared layout for the legal pages: compact header, readable column, the Legal menu (#184). */
export default function LegalPage({ title, summary, updated, path, parent, sections, children }: Props) {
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
              {sections && (
                <nav aria-label="Products" className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                  <span className="text-muted">Products:</span>
                  {LEGAL_SECTIONS.map((s) => (
                    <a key={s.id} href={`#${s.id}`} className="inline-flex min-h-11 items-center font-semibold text-primary hover:text-primary-hover md:min-h-0">
                      {s.label}
                    </a>
                  ))}
                </nav>
              )}
              {children}
            </article>
            <aside className="lg:sticky lg:top-24 self-start">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted mb-3">Legal</h2>
              <ul className="space-y-2 text-sm">
                {LEGAL_MENU.map((r) => (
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
