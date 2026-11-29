import 'server-only';
import { notFound, redirect } from 'next/navigation';
import { SUSPENDED_NOTICE, orgContext, orgKb, type OrgCtx, type OrgKb } from '@/modules/chat';
import { needsStepUp, requireAccount, requireRecentSignIn } from '@/lib/server/session';

/**
 * Customer admin (#102): the signed-in account as a member of an organization. Pages of an
 * organization the account isn't in are not found. Changes need a recent sign-in. A suspended
 * organization (#105) is read-only: locked is true and changes go back with the notice.
 */
export async function member(
  org: string,
  back: string,
  opts: { write?: boolean; owner?: boolean } = {},
): Promise<{ ctx: OrgCtx; locked: boolean; reauth: boolean }> {
  const account = await requireAccount(back);
  // Viewing the site as someone shows nothing here: members manage their own organizations
  if (account.impersonatedBy || !/^[a-z0-9][a-z0-9-]{0,39}$/.test(org)) notFound();
  const ctx = await orgContext({ id: account.id, email: account.email }, org);
  if (!ctx) notFound();
  if (opts.owner && ctx.role !== 'owner') notFound();
  if (opts.write && ctx.suspended) redirect(`${back}?err=1&msg=${encodeURIComponent(SUSPENDED_NOTICE)}`);
  if (opts.write) requireRecentSignIn(account, back);
  const stepUp = needsStepUp(account);
  return { ctx, locked: stepUp || ctx.suspended, reauth: stepUp && !ctx.suspended };
}

export async function memberKb(org: string, kbKey: string, back: string, opts: { write?: boolean } = {}): Promise<{ ctx: OrgCtx; kb: OrgKb; locked: boolean; reauth: boolean }> {
  const m = await member(org, back, opts);
  const kb = /^[a-z0-9][a-z0-9-]{0,39}$/.test(kbKey) ? await orgKb(m.ctx, kbKey) : null;
  if (!kb) notFound();
  return { ...m, kb };
}

export const orgPath = (org: string, rest = '') => `/chat-admin/${org}${rest}`;
export const kbPath = (org: string, kb: string, rest = '') => `/chat-admin/${org}/kb/${kb}${rest}`;
