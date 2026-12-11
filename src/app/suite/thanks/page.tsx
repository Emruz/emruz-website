import Link from 'next/link';
import { CheckCircle2 } from 'lucide-react';
import { DetailHeader, Container } from '@/components';
import { MOTIV_DOWNLOAD_URL } from '@/content/products';

export const metadata = { title: { absolute: 'Thanks for buying Emruz Suite' }, robots: { index: false } };

export default function SuiteThanksPage() {
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Emruz Suite', href: '/suite' }, { label: 'Thank you' }]}
        title="Thanks for buying Emruz Suite"
        summary="Your subscription ID is on its way to your email."
      />
      <section className="py-10 md:py-12">
        <Container>
          <CheckCircle2 className="w-8 h-8 text-success-strong mb-4" />
          <ol className="list-decimal pl-5 space-y-2 text-body max-w-2xl">
            <li>
              <Link href={MOTIV_DOWNLOAD_URL} className="text-primary font-semibold">Download Motiv</Link>, open Settings &gt; License and choose{' '}
              <strong>Register this computer</strong>, or paste the subscription ID from the email.
            </li>
            <li>Motiv Brain uses the same subscription ID once its app supports it.</li>
            <li>
              The kits are on your account: connect Claude or another MCP app as shown on <Link href="/kits" className="text-primary font-semibold">the kits page</Link>.
            </li>
          </ol>
          <Link
            href="/motiv/account"
            className="mt-6 inline-block bg-primary text-on-primary px-6 py-3 rounded-lg font-semibold hover:bg-primary-hover transition-colors"
          >
            Go to your account
          </Link>
          <p className="mt-3 text-sm text-muted">It can take a minute for a new purchase to appear there.</p>
        </Container>
      </section>
    </>
  );
}
