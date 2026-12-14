'use server';

import { redirect } from 'next/navigation';
import { isUuid } from '@/lib/server/api';
import { db } from '@/lib/server/db';
import { deactivateDevice, type SubscriptionRow } from '@/lib/server/licensing';
import { currentAccount } from '@/lib/server/session';

export async function removeDevice(form: FormData) {
  const account = await currentAccount();
  if (!account) redirect('/signin?next=/account');
  const subId = form.get('subscription');
  const deviceId = String(form.get('device') || '');
  if (isUuid(subId)) {
    const [s] = await db()<SubscriptionRow[]>`select * from subscriptions where id = ${subId} and account_id = ${account.id}`;
    if (s) await deactivateDevice(s, deviceId, `account:${account.id}`);
  }
  redirect('/account?removed=1');
}
