import Link from 'next/link';
import { DetailHeader, Container } from '@/components';
import { confirmWaitlistUpdateAction } from '../actions';

export const metadata = { title: 'Waitlist', robots: { index: false } };

const RESULTS = {
  saved: ['Your changes are saved', 'Thanks. Your waiting list entry is updated.'],
  invalid: ['That link did not work', 'The link is invalid or incomplete. Fill in the form again to request the change.'],
  expired: ['That link did not work', 'The link has expired. Fill in the form again and we will send a new one.'],
  replaced: ['That link did not work', 'This change was already made, or a newer request replaced it. Use the link in the latest email.'],
} as const;

/**
 * A confirmed member confirms changes to their entry (#125). Opening the link only shows the button;
 * the change applies on the POST, so mail scanners that open links change nothing.
 */
export default async function UpdatePage({ searchParams }: { searchParams: Promise<{ id?: string; sig?: string; t?: string; result?: string }> }) {
  const { id, sig, t, result } = await searchParams;
  const done = result && Object.hasOwn(RESULTS, result) ? RESULTS[result as keyof typeof RESULTS] : null;
  const ask = !done && id && sig && t;
  const [title, summary] = done ?? (ask ? ['Save your changes?', 'Press Save to update your waiting list entry.'] : RESULTS.invalid);
  return (
    <>
      <DetailHeader breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Waitlist' }]} title={title} summary={summary} />
      <section className="py-8">
        <Container>
          {ask ? (
            <form action={confirmWaitlistUpdateAction}>
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="sig" value={sig} />
              <input type="hidden" name="t" value={t} />
              <button type="submit" className="rounded-lg bg-primary px-4 py-2 font-semibold text-on-primary hover:bg-primary-hover">
                Save
              </button>
            </form>
          ) : (
            <Link href="/" className="text-primary font-semibold">Back to home →</Link>
          )}
        </Container>
      </section>
    </>
  );
}
