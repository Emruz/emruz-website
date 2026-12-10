import Link from 'next/link';
import { DetailHeader, Container } from '@/components';

export const metadata = { title: 'Email change', robots: { index: false } };

const OPS = {
  approve: { title: 'Approve this email change', summary: 'Press Approve to allow the change on your Emruz account.', button: 'Approve' },
  confirm: { title: 'Confirm your email', summary: 'Press Confirm to finish the change on your Emruz account.', button: 'Confirm' },
  cancel: { title: 'Not you?', summary: 'Press Cancel the change to stop it and let us know.', button: 'Cancel the change' },
} as const;

/** What the link did; null means show the button. */
export const RESULTS: Record<string, [string, string]> = {
  removed: ['Address removed', 'The address was removed from the account.'],
  confirm_sent: ['Approved', 'We sent a confirmation link to the new address. The change applies when it is opened there.'],
  added: ['Address added', 'The new address is on the account.'],
  default: ['Default email changed', 'The new address is now the default. We let the previous address know.'],
  cancelled: ['Change cancelled', 'Nothing was changed, and the account was signed out everywhere. Sign in and review your account; if you think someone else is using it, contact us.'],
  already_done: ['That change already went through', 'The account was signed out everywhere. Contact us right away so we can check your account and change it back.'],
  stale: ['This change no longer applies', 'The account changed since it was requested. Start again from your profile page.'],
  taken: ['That address is in use', 'Another Emruz account already uses that address, so nothing was changed.'],
  failed: ['We could not send the email', 'Please try again shortly from your profile page.'],
  invalid: ['This link has expired or was already used', 'Links work once, for 20 minutes. Start again from your profile page.'],
  limit: ['Too many attempts', 'Try again in an hour.'],
};

// The emailed link lands here; the button posts the token so link scanners
// that open URLs in advance can't use it up.
export default async function EmailChangePage({ searchParams }: { searchParams: Promise<{ op?: string; token?: string; result?: string }> }) {
  const sp = await searchParams;
  const result = sp.result && Object.hasOwn(RESULTS, sp.result) ? RESULTS[sp.result] : null;
  const op = sp.op && Object.hasOwn(OPS, sp.op) ? OPS[sp.op as keyof typeof OPS] : null;
  const title = result?.[0] ?? op?.title ?? RESULTS.invalid[0];
  const summary = result?.[1] ?? op?.summary ?? RESULTS.invalid[1];
  const contact = sp.result === 'cancelled' || sp.result === 'already_done';

  return (
    <>
      <DetailHeader breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Email change' }]} title={title} summary={summary} />
      <section className="py-10">
        <Container>
          {!result && op ? (
            <form action="/auth/email-change/confirm" method="post">
              <input type="hidden" name="op" value={sp.op} />
              <input type="hidden" name="token" value={sp.token || ''} />
              <button className="bg-primary text-on-primary px-6 py-3 rounded-lg font-semibold hover:bg-primary-hover transition-colors">
                {op.button}
              </button>
            </form>
          ) : (
            <p className="flex flex-wrap gap-4 text-sm font-semibold">
              <Link href="/account" className="text-primary hover:underline">Your profile</Link>
              {contact && <Link href="/contact" className="text-primary hover:underline">Contact us</Link>}
            </p>
          )}
        </Container>
      </section>
    </>
  );
}
