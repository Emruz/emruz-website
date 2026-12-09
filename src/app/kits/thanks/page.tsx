import Link from 'next/link';
import { CheckCircle2 } from 'lucide-react';
import { DetailHeader, Container, ConnectGuide } from '@/components';
import { SITE_URL } from '@/lib/server/config';

export const metadata = { title: { absolute: 'Thanks for buying Emruz kits' }, robots: { index: false } };

export default function KitsThanksPage() {
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Kits', href: '/kits' }, { label: 'Thank you' }]}
        title="Thanks for buying Emruz kits"
        summary="A receipt and setup steps are on their way to your email."
      />
      <section className="py-10 md:py-12">
        <Container>
          <CheckCircle2 className="w-8 h-8 text-success-strong mb-4" />
          <h2 className="mb-4 text-xl font-bold text-heading">Connect your app</h2>
          <p className="mb-6 text-body">Sign in with the Emruz account you bought with when your app asks.</p>
          <ConnectGuide siteUrl={SITE_URL} />
          <Link
            href="/motiv/account#kits"
            className="mt-6 inline-block bg-primary text-on-primary px-6 py-3 rounded-lg font-semibold hover:bg-primary-hover transition-colors"
          >
            See your kits
          </Link>
          <p className="mt-3 text-sm text-muted">It can take a minute for a new purchase to appear there.</p>
        </Container>
      </section>
    </>
  );
}
