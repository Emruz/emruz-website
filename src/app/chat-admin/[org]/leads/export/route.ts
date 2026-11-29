import { exportOrgLeads, orgContext } from '@/modules/chat';
import { currentAccount, needsStepUp } from '@/lib/server/session';

// Leads as CSV (#102): members only, with a recent sign-in since it is personal data.
export async function GET(_req: Request, { params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  const a = await currentAccount();
  const ctx = a && !a.impersonatedBy && /^[a-z0-9][a-z0-9-]{0,39}$/.test(org) ? await orgContext({ id: a.id, email: a.email }, org) : null;
  if (!a || !ctx) return new Response('Not found', { status: 404 });
  if (needsStepUp(a)) return Response.redirect(new URL(`/signin?reauth=1&next=${encodeURIComponent(`/chat-admin/${org}/leads`)}`, _req.url), 303);
  const csv = await exportOrgLeads(ctx);
  return new Response(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${org}-chat-leads.csv"`,
      'cache-control': 'no-store',
    },
  });
}
