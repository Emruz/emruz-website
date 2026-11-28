import { Container, DetailHeader } from '@/components';
import { inviteByToken } from '@/modules/chat';
import { requireAccount } from '@/lib/server/session';
import { Notice } from '@/app/admin/motiv/ui';
import { acceptInviteAction } from '../../actions';

export const metadata = { title: 'Invitation', robots: { index: false } };

// Accept an invitation to manage an organization's chat (#102), signed in with the invited address.
export default async function InvitePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { token } = await params;
  const sp = await searchParams;
  const account = await requireAccount(`/chat-admin/invite/${token}`);
  const invite = await inviteByToken(token);
  const matches = !!invite && account.verifiedEmails.includes(invite.email);
  return (
    <>
      <DetailHeader breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Invitation' }]} title={invite ? `Manage ${invite.org_name}'s chat` : 'Invitation'} />
      <section className="py-8">
        <Container className="max-w-2xl space-y-4">
          <Notice msg={sp.msg} error={!!sp.err} />
          {!invite ? (
            <p className="text-gray-700">This invitation has expired, was used already or was withdrawn. Ask for a new one.</p>
          ) : !matches ? (
            <p className="text-gray-700">
              This invitation is for <strong>{invite.email}</strong>, and you&apos;re signed in as {account.email}. Sign out and sign in with {invite.email} to accept it.
            </p>
          ) : (
            <form action={acceptInviteAction} className="space-y-4">
              <input type="hidden" name="token" value={token} />
              <p className="text-gray-700">
                You&apos;re invited to manage {invite.org_name}&apos;s website chat as {invite.role === 'owner' ? 'an owner' : 'an editor'}.
              </p>
              <button className="rounded-md bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700">Accept</button>
            </form>
          )}
        </Container>
      </section>
    </>
  );
}
