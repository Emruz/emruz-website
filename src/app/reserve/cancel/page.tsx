import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Container, DetailHeader } from '@/components';
import { dollars } from '@/lib/server/launch/core';
import { cancelReservation, reservationByLink } from '@/lib/server/launch/offer';
import { waitlistProduct } from '@/lib/server/waitlist';

export const metadata = { title: 'Reservation', robots: { index: false } };

/** Cancel a founder's reservation (#114). A button, not the link itself, so email scanners can't cancel by opening it. */
async function cancel(form: FormData) {
  'use server';
  const id = String(form.get('id') || '');
  const sig = String(form.get('sig') || '');
  const r = await cancelReservation(id, sig);
  redirect(`/reserve/cancel?id=${encodeURIComponent(id)}&sig=${encodeURIComponent(sig)}&done=${r.ok ? '1' : '0'}`);
}

export default async function CancelPage({ searchParams }: { searchParams: Promise<{ id?: string; sig?: string; done?: string }> }) {
  const { id, sig, done } = await searchParams;
  const r = await reservationByLink(id, sig);
  const name = r ? (await waitlistProduct(r.product))?.name ?? r.product : null;
  const title = !r ? 'That link did not work' : r.status === 'cancelled' ? 'Your reservation is cancelled' : r.status === 'reserved' ? `Cancel your ${name} reservation?` : 'This reservation can no longer be cancelled here';
  const summary = !r
    ? 'The link is invalid or incomplete. Contact us and we will help.'
    : r.status === 'cancelled'
      ? 'Your card has been removed and nothing was charged.'
      : r.status === 'reserved'
        ? `Your founder's place at ${dollars(r.price_cents)} is reserved. Nothing has been charged. If you cancel, your card is removed and the place goes to someone else.`
        : 'The charge has already been made or the reservation has ended. Contact us and we will help.';
  return (
    <>
      <DetailHeader breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Reservation' }]} title={title} summary={summary} />
      <section className="py-8">
        <Container>
          {done === '0' && <p role="alert" className="mb-4 text-sm text-danger-strong">That reservation could not be cancelled.</p>}
          {r?.status === 'reserved' ? (
            <form action={cancel}>
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="sig" value={sig} />
              <button type="submit" className="rounded-lg border border-danger-line px-4 py-2 font-semibold text-danger-strong hover:bg-danger-surface">
                Cancel my reservation
              </button>
            </form>
          ) : (
            <Link href={r ? '/' : '/contact'} className="text-primary font-semibold">
              {r ? 'Back to home →' : 'Contact us →'}
            </Link>
          )}
        </Container>
      </section>
    </>
  );
}
