import { DetailHeader, Container } from '@/components';
import { ASSISTANT_NAME } from '@/lib/brand';
import { confirmChatLead } from './actions';

export const metadata = { title: 'Confirm your request', robots: { index: false } };

// The emailed link lands here; the button posts the token so link scanners can't confirm it (#96).
export default async function ConfirmChatLeadPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; done?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const done = sp.done === 'call' || sp.done === 'lead' ? sp.done : null;
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Confirm your request' }]}
        title="Confirm your request"
        summary={done ? 'Thanks. Your request is with our team.' : sp.error ? 'This link can no longer be used.' : 'Press confirm to send your request to our team.'}
      />
      <section className="py-10 min-h-[40vh]">
        <Container>
          {done ? (
            <p role="status" className="max-w-2xl p-4 rounded-lg bg-success-surface border border-success-line text-success-strong">
              {done === 'call'
                ? 'Your call request is confirmed. We will email you to agree a time.'
                : 'Your request is confirmed. We will reply by email.'}
            </p>
          ) : sp.error ? (
            <p role="alert" className="max-w-2xl p-4 rounded-lg bg-danger-surface border border-danger-line text-danger-strong">
              This link has expired or was already used. You can ask again from the {ASSISTANT_NAME} chat or the contact page.
            </p>
          ) : (
            <form action={confirmChatLead}>
              <input type="hidden" name="token" value={sp.token || ''} />
              <button className="bg-primary text-on-primary px-6 py-3 rounded-lg font-semibold hover:bg-primary-hover transition-colors">Confirm</button>
            </form>
          )}
        </Container>
      </section>
    </>
  );
}
