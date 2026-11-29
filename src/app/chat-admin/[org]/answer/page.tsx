import { redirect } from 'next/navigation';
import { orgKb } from '@/modules/chat';
import { kbPath, member, orgPath } from '../../member';

// "Answer this" from the review page (#102): a new entry in the chosen knowledge base.
export default async function AnswerThis({ params, searchParams }: { params: Promise<{ org: string }>; searchParams: Promise<{ kb?: string; q?: string; norm?: string }> }) {
  const { org } = await params;
  const sp = await searchParams;
  const { ctx } = await member(org, orgPath(org, '/review'));
  const kb = sp.kb && /^[a-z0-9][a-z0-9-]{0,39}$/.test(sp.kb) ? await orgKb(ctx, sp.kb) : null;
  if (!kb) redirect(orgPath(org, '/review'));
  redirect(`${kbPath(org, kb.key, '/new')}?q=${encodeURIComponent((sp.q ?? '').slice(0, 300))}&norm=${encodeURIComponent((sp.norm ?? '').slice(0, 300))}`);
}
