import Link from 'next/link';
import Container from './Container';
import SiteSearch from './SiteSearch';
import { sitePages } from '@/content/navigation';

/**
 * Branded page for a missing page or an error (#116): what happened, what to do next,
 * then home, search and contact. Nothing that runs only on the server, so error.tsx can use it.
 */
export default function ErrorScreen({
  code,
  title,
  message,
  children,
}: {
  code: string;
  title: string;
  message: string;
  /** Extra actions shown first, such as Try again. */
  children?: React.ReactNode;
}) {
  return (
    <section className="py-12 md:py-20">
      <Container size="sm">
        <p className="text-sm font-semibold uppercase tracking-wide text-primary">{code}</p>
        <h1 className="mt-2 text-3xl md:text-4xl font-bold text-heading">{title}</h1>
        <p className="mt-3 max-w-2xl text-lg text-body">{message}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          {children}
          <Link href="/" className="inline-flex min-h-11 items-center rounded-lg bg-primary px-5 font-semibold text-on-primary hover:bg-primary-hover transition-colors">
            Go to the home page
          </Link>
          <Link href="/contact" className="inline-flex min-h-11 items-center rounded-lg border border-input px-5 font-semibold text-heading hover:bg-surface transition-colors">
            Contact us
          </Link>
        </div>
        <div className="mt-10 max-w-xl">
          <SiteSearch pages={sitePages()} />
        </div>
      </Container>
    </section>
  );
}
