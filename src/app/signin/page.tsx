import Link from 'next/link';
import { redirect } from 'next/navigation';
import { DetailHeader, Container } from '@/components';
import SignInOptions from '@/components/account/SignInOptions';
import { currentAccount, safeNext } from '@/lib/server/session';

export const metadata = { title: 'Sign in', robots: { index: false } };

const errors: Record<string, string> = {
  expired: 'That sign-in took too long or was interrupted. Please try again.',
  cancelled: 'Sign-in was cancelled. Choose a sign-in option below to try again.',
  failed: 'Sign-in failed. Please try again or use an email link.',
  unavailable: 'That sign-in option is not available yet. Use an email link instead.',
  email: 'Enter a valid email address.',
  send: 'We could not send the email. Please try again shortly.',
  link: 'That sign-in link has expired or was already used. Request a new one.',
  claim: 'Sign in to the account that asked to add that email, then open the link again.',
};

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; reauth?: string; method?: string }> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const reauth = sp.reauth === '1';
  if (!reauth && !sp.error && (await currentAccount())) redirect(next);
  const error = sp.error ? errors[sp.error] ?? sp.error : null;
  // Invite and purchase emails link here with method=email; email errors keep the form open (#149)
  const emailOpen = sp.method === 'email' || ['email', 'send', 'link', 'failed', 'unavailable'].includes(sp.error ?? '');

  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Sign in' }]}
        title="Sign in or create an account"
        summary="One Emruz account for Motiv, Motiv Brain and the kits."
      />
      <section className="py-10 md:py-12">
        <Container>
          <div className="max-w-md">
            {reauth && !error && (
              <div role="status" className="mb-6 p-4 bg-surface-tint border border-primary-soft text-primary-hover rounded-lg text-sm">
                For your security, sign in again to continue.
              </div>
            )}
            {error && (
              <div role="alert" className="mb-6 p-4 bg-danger-surface border border-danger-line text-danger-strong rounded-lg text-sm">
                {error}
              </div>
            )}
            <SignInOptions next={next} emailOpen={emailOpen} />
            <p className="mt-6 text-sm text-muted">
              Use the email you bought with, or any sign-in linked to it. New here? Signing in creates your account. By signing in you agree to our <Link href="/terms" className="underline">terms of service</Link> and <Link href="/privacy" className="underline">privacy policy</Link>.
            </p>
          </div>
        </Container>
      </section>
    </>
  );
}
