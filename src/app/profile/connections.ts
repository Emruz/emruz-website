'use server';

// Sign-in methods and connected apps on /profile (#180), kept apart from the profile and email
// actions in actions.ts, which never touch identities.
import { redirect } from 'next/navigation';
import { isUuid } from '@/lib/server/api';
import { db, logEvent } from '@/lib/server/db';
import { revokeOwnGrant } from '@/lib/server/kits/store';
import { currentAccount } from '@/lib/server/session';

/** Unlink a sign-in method. Never the last one. */
export async function unlinkIdentity(form: FormData) {
  const account = await currentAccount();
  if (!account) redirect('/signin?next=/profile%23signin');
  if (account.impersonatedBy) throw new Error('Switch back to your own account to change sign-in methods');
  const id = form.get('identity');
  if (isUuid(id)) {
    // Never remove the last way to sign in
    const removed = await db()`
      delete from identities where id = ${id} and account_id = ${account.id}
        and (select count(*) from identities where account_id = ${account.id}) > 1
      returning provider`;
    if (removed.length) await logEvent('identity_unlinked', { provider: removed[0].provider }, { accountId: account.id });
  }
  redirect('/profile#signin');
}

/** Disconnect an MCP app: ends its grant, so its access and refresh tokens stop working at once. */
export async function revokeApp(form: FormData) {
  const account = await currentAccount();
  if (!account) redirect('/signin?next=/profile%23apps');
  if (account.impersonatedBy) throw new Error('Switch back to your own account to disconnect an app');
  const id = form.get('grant');
  if (isUuid(id)) await revokeOwnGrant(account.id, id);
  redirect('/profile?app=revoked#apps');
}
