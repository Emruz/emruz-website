import Link from 'next/link';
import BotCheck from '@/components/BotCheck';
import { DetailHeader, Container } from '@/components';
import { REQUEST_ERRORS, REQUEST_KINDS, REQUEST_KIND_LABELS } from '@/lib/privacy/core';
import { submitPrivacyRequest } from './actions';

export const metadata = {
  title: 'Privacy requests',
  description: 'Ask Emruz for a copy of your data, a correction, deletion, or to opt out.',
};

const errors: Record<string, string> = {
  limit: 'Too many requests. Try again later.',
  failed: 'We could not send the confirmation email. Please try again shortly.',
  busy: "We can't send the confirmation email right now. Please try again tomorrow.",
};

const input = 'w-full px-4 py-3 border border-input rounded-lg focus:border-primary focus:ring-2 focus:ring-primary-soft';

export default async function PrivacyRequestPage({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string }> }) {
  const sp = await searchParams;
  const known = (REQUEST_ERRORS as readonly string[]).includes(sp.error ?? '');
  const error = sp.error ? (errors[sp.error] ?? (known ? sp.error : 'Check the form and try again.')) : null;
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Privacy', href: '/privacy' }, { label: 'Requests' }]}
        title="Privacy requests"
        summary="Ask for a copy of your data, a correction, deletion, or to opt out. We confirm by email, then respond within 30 days (45 for California residents)."
      />
      <section className="py-10 bg-surface min-h-[60vh]">
        <Container>
          <div className="max-w-2xl space-y-6">
            <p className="text-sm text-body">
              Have an account?{' '}
              <Link href="/profile#data" className="font-semibold text-primary hover:underline">Your profile</Link> lets you download
              your data straight away, or ask us to delete your account.
            </p>
            {sp.sent ? (
              <p role="status" className="p-4 rounded-lg bg-success-surface border border-success-line text-success-strong">
                Check your inbox. Open the link we sent to confirm your request.
              </p>
            ) : (
              <form action={submitPrivacyRequest} className="rounded-xl border border-line bg-page p-6 space-y-5">
                {error && <p role="alert" className="text-sm text-danger-strong font-semibold">{error}</p>}
                <BotCheck />
                <fieldset className="space-y-2">
                  <legend className="font-semibold text-heading mb-1">What would you like us to do?</legend>
                  {REQUEST_KINDS.map((k, i) => (
                    <label key={k} className="flex gap-3 text-heading">
                      <input type="radio" name="kind" value={k} required defaultChecked={i === 0} />
                      {REQUEST_KIND_LABELS[k]}
                    </label>
                  ))}
                </fieldset>
                <div>
                  <label htmlFor="email" className="block font-semibold text-heading mb-1">Email address</label>
                  <input id="email" name="email" type="email" required autoComplete="email" className={input} />
                  <p className="mt-1 text-sm text-body">The address you used with Emruz. We send a confirmation link to it.</p>
                </div>
                <div>
                  <label htmlFor="name" className="block font-semibold text-heading mb-1">Name (optional)</label>
                  <input id="name" name="name" autoComplete="name" className={input} />
                </div>
                <div>
                  <label htmlFor="details" className="block font-semibold text-heading mb-1">Details</label>
                  <textarea id="details" name="details" rows={4} className={input} />
                  <p className="mt-1 text-sm text-body">Required for corrections: tell us what should change.</p>
                </div>
                <label className="flex gap-3 text-heading">
                  <input type="checkbox" name="california" />
                  I am a California resident
                </label>
                <button className="w-full rounded-lg bg-primary py-3 font-semibold text-on-primary hover:bg-primary-hover">Send request</button>
              </form>
            )}
          </div>
        </Container>
      </section>
    </>
  );
}
