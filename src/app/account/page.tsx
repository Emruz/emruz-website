import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DetailHeader, Container } from '@/components';
import { requireAccount } from '@/lib/server/session';
import { avatarUrl } from '@/lib/server/avatars';
import { getProfile } from '@/lib/server/profile';
import { changeStatus, describeChange, emailChangesFor, STATUS_LABEL } from '@/lib/server/email-changes';
import { initials } from '@/lib/initials';
import ProfileCard from './ProfileCard';
import RefreshMe from './RefreshMe';

export const metadata = { title: 'Your profile', robots: { index: false } };

const emailMessages: Record<string, [string, boolean]> = {
  approve: ['We emailed your default address to approve this change. Open that link within 20 minutes.', true],
  sent: ['Check that inbox for a confirmation link. The address is added when you open it.', true],
  added: ['Email address added.', true],
  done: ['Email address added.', true],
  default: ['Default email updated.', true],
  removed: ['Email address removed.', true],
  taken: ['That email is already used by another account.', false],
  invalid: ['Enter a valid email address.', false],
  same: ['That address is already on your profile.', false],
  limit: ['Too many requests. Try again in an hour.', false],
  failed: ['We could not send the email. Please try again shortly.', false],
  expired: ['That link is no longer used. Start the change again below.', false],
};

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ saved?: string; email?: string; edit?: string; data?: string }> }) {
  const sp = await searchParams;
  const a = await requireAccount('/account');
  const profile = await getProfile(a.id);
  if (!profile) notFound();
  const e = sp.email && Object.hasOwn(emailMessages, sp.email) ? emailMessages[sp.email] : null;
  const [latest] = await emailChangesFor(a.id, 1);
  const pending = latest && ['awaiting_approval', 'awaiting_confirmation'].includes(changeStatus(latest)) ? latest : null;
  const message = e ? { text: e[0], ok: e[1] } : sp.saved ? { text: 'Profile saved.', ok: true } : null;

  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Your profile' }]}
        title="Your profile"
        summary="Your contact details. Emruz uses them when we work together."
      />
      <section className="py-10 bg-surface min-h-[60vh]">
        <Container>
          <RefreshMe when={sp.saved || sp.email || sp.edit} />
          <div className="max-w-3xl space-y-6">
            {a.impersonatedBy && (
              <p className="p-3 rounded-lg bg-warning-surface border border-warning-line text-sm text-warning-strong">
                You are viewing as this user. Switch back to edit a profile.
              </p>
            )}
            {pending && (
              <p role="status" className="p-3 rounded-lg bg-surface-tint border border-primary-soft text-sm text-body">
                Pending change: {describeChange(pending.action, pending.email).replace(' your Emruz account', ' your account')}.{' '}
                {STATUS_LABEL[changeStatus(pending)]}.
              </p>
            )}
            <ProfileCard
              profile={profile}
              photo={avatarUrl(a)}
              initials={initials(a)}
              startEditing={sp.edit === '1'}
              message={message}
              locked={!!a.impersonatedBy}
            />
            {!a.impersonatedBy && (
              <div className="rounded-xl border border-line bg-page p-6">
                <h2 className="text-lg font-semibold text-heading">Your data</h2>
                {sp.data === 'limit' && (
                  <p role="alert" className="mt-2 text-sm text-danger-strong">Too many downloads. Try again in an hour.</p>
                )}
                <p className="mt-1 text-sm text-body">
                  Download a copy of what Emruz holds about you, or ask us to delete your account. Both ask you to sign in
                  again if it&apos;s been more than an hour.
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <a href="/account/export" className="rounded-lg border border-input px-4 py-2 text-sm font-semibold text-heading hover:bg-surface">
                    Download my data
                  </a>
                  <Link href="/account/delete" className="rounded-lg border border-danger-line px-4 py-2 text-sm font-semibold text-danger-strong hover:bg-danger-surface">
                    Request account deletion
                  </Link>
                </div>
              </div>
            )}
            <p className="text-sm text-body">
              Sign-in methods and subscriptions are on{' '}
              <Link href="/motiv/account" className="text-primary font-semibold hover:underline">your account page</Link>.
            </p>
          </div>
        </Container>
      </section>
    </>
  );
}
