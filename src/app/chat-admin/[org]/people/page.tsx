import { Container, DetailHeader, SaveBar } from '@/components';
import { orgInvites, orgMembers } from '@/modules/chat';
import { fmtDate } from '@/lib/server/queries';
import { btn, danger, Notice, ReauthBanner } from '@/app/admin/motiv/ui';
import { member, orgPath } from '../../member';
import { inviteAction, memberRoleAction, removeMemberAction, revokeInviteAction } from '../../actions';

export const metadata = { title: 'People', robots: { index: false } };

// Owners invite and manage the people who manage the chat (#102).
export default async function OrgPeople({ params, searchParams }: { params: Promise<{ org: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { org } = await params;
  const sp = await searchParams;
  const back = orgPath(org, '/people');
  const { ctx, locked, reauth } = await member(org, back, { owner: true });
  const [members, invites] = await Promise.all([orgMembers(ctx), orgInvites(ctx)]);
  return (
    <>
      <DetailHeader breadcrumbs={[{ label: 'Chat admin', href: '/chat-admin' }, { label: ctx.orgName, href: orgPath(org) }, { label: 'People' }]} title="People" summary="Owners manage everything, people included. Editors manage the knowledge bases, review and leads." />
      <section className="py-8">
        <Container className="space-y-8">
          {reauth && <ReauthBanner next={back} />}
          <Notice msg={sp.msg} error={!!sp.err} />
          <form action={inviteAction} className="max-w-2xl space-y-4 rounded-xl border border-gray-200 p-5">
            <SaveBar label="Send invitation" note="They accept by signing in with this address." disabled={locked} />
            <input type="hidden" name="org" value={org} />
            <fieldset disabled={locked} className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label htmlFor="inv-email" className="block text-sm font-medium text-gray-900">Email</label>
                <input id="inv-email" name="email" type="email" required maxLength={254} className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label htmlFor="inv-role" className="block text-sm font-medium text-gray-900">Role</label>
                <select id="inv-role" name="role" defaultValue="editor" className="mt-1 w-full rounded-md border border-gray-300 px-2 py-2 text-sm">
                  <option value="editor">Editor</option>
                  <option value="owner">Owner</option>
                </select>
              </div>
            </fieldset>
          </form>
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Members</h2>
            <ul className="mt-3 divide-y divide-gray-200 rounded-xl border border-gray-200">
              {members.map((m) => (
                <li key={m.account_id} className="flex flex-wrap items-center gap-3 p-4 text-sm">
                  <span className="mr-auto font-semibold text-gray-900">
                    {m.email ?? 'Deleted account'}
                    {m.account_id === ctx.accountId && ' (you)'}
                  </span>
                  <form action={memberRoleAction} className="flex items-center gap-2">
                    <input type="hidden" name="org" value={org} />
                    <input type="hidden" name="account" value={m.account_id} />
                    <input type="hidden" name="role" value={m.role === 'owner' ? 'editor' : 'owner'} />
                    <span className="text-gray-600">{m.role}</span>
                    <button disabled={locked} className={btn}>Make {m.role === 'owner' ? 'editor' : 'owner'}</button>
                  </form>
                  <form action={removeMemberAction}>
                    <input type="hidden" name="org" value={org} />
                    <input type="hidden" name="account" value={m.account_id} />
                    <button disabled={locked} className={danger}>Remove</button>
                  </form>
                </li>
              ))}
            </ul>
          </div>
          {invites.length > 0 && (
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Waiting to accept</h2>
              <ul className="mt-3 divide-y divide-gray-200 rounded-xl border border-gray-200">
                {invites.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center gap-3 p-4 text-sm">
                    <span className="mr-auto">
                      {i.email} · {i.role} · expires {fmtDate(i.expires_at)}
                    </span>
                    <form action={revokeInviteAction}>
                      <input type="hidden" name="org" value={org} />
                      <input type="hidden" name="id" value={i.id} />
                      <button disabled={locked} className={btn}>Withdraw</button>
                    </form>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Container>
      </section>
    </>
  );
}
