import { NextResponse } from 'next/server';
import { currentAccount, isAdmin, needsStepUp, stepUpEndsAt } from '@/lib/server/session';
import { siteSettings } from '@/lib/server/settings';
import { db } from '@/lib/server/db';
import { staffRole } from '@/lib/server/workbench';
import { avatarUrl } from '@/lib/server/avatars';
import { partnerRole } from '@/lib/server/partners';
import { memberOrgs } from '@/modules/chat';

// Who is signed in, for the header's account menu. Pages stay static; the
// header asks this after load. SessionGuard also reads when the session and
// step-up end and the idle sign-out period, and sets timers instead of polling (#177).
// Motiv doesn't call this; add fields, don't rename or remove them.
export async function GET() {
  try {
    const a = await currentAccount();
    const isStaff = a ? !!(await staffRole(a)) : false;
    const isPartner = a && !isStaff ? !!(await partnerRole(a)) : false;
    // Manages a customer chat (#102)
    const isChatMember = a && !a.impersonatedBy ? (await memberOrgs(a.id)).length > 0 : false;
    const isClient = a ? !!(await db()`select 1 from client_contacts where account_id = ${a.id} limit 1`).length : false;
    const idleMinutes = a ? (await siteSettings()).idleSignOutMinutes : 0;
    return NextResponse.json(
      a
        ? { account: { email: a.email, name: a.name, avatar: avatarUrl(a) }, isAdmin: isAdmin(a), isStaff, isPartner, isClient, isChatMember, impersonatedBy: a.impersonatedBy?.email ?? null, stepUp: needsStepUp(a), expiresAt: a.sessionEndsAt.toISOString(), stepUpAt: stepUpEndsAt(a).toISOString(), idleMinutes }
        : { account: null },
      { headers: { 'cache-control': 'private, no-store' } },
    );
  } catch {
    return NextResponse.json({ account: null }, { headers: { 'cache-control': 'no-store' } });
  }
}
