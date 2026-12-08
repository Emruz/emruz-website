import Link from 'next/link';
import { DetailHeader, Container } from '@/components';
import { waitlistForLeaveLink } from '@/lib/server/waitlist';
import { leaveWaitlistAction } from '../actions';

export const metadata = { title: 'Waitlist', robots: { index: false } };

/** Opening the link only shows the button; leaving is a POST (#125), so mail scanners that open links change nothing. */
export default async function LeavePage({ searchParams }: { searchParams: Promise<{ id?: string; sig?: string }> }) {
  const { id, sig } = await searchParams;
  const entry = await waitlistForLeaveLink(id, sig);
  const title = !entry ? 'That link did not work' : entry.left ? 'You have left the list' : `Leave the ${entry.name} list?`;
  const summary = !entry
    ? 'The link is invalid or incomplete. Contact us and we will remove you.'
    : entry.left
      ? `You will not get the ${entry.name} launch email.`
      : `You will not get the ${entry.name} launch email or updates.`;
  return (
    <>
      <DetailHeader breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Waitlist' }]} title={title} summary={summary} />
      <section className="py-8">
        <Container>
          {entry && !entry.left ? (
            <form action={leaveWaitlistAction}>
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="sig" value={sig} />
              <button type="submit" className="rounded-lg bg-primary px-4 py-2 font-semibold text-on-primary hover:bg-primary-hover">
                Leave the list
              </button>
            </form>
          ) : (
            <Link href={entry ? '/' : '/contact'} className="text-primary font-semibold">
              {entry ? 'Back to home →' : 'Contact us →'}
            </Link>
          )}
        </Container>
      </section>
    </>
  );
}
