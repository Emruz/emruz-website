import { exportFaqs } from '@/lib/server/chat/core';
import { listFaqs, rowToFaq } from '@/lib/server/chat/admin';
import { currentAccount, isAdmin } from '@/lib/server/session';

// The whole FAQ as one Markdown file (#97), for code-side updates (scripts/faq-split.mjs) or another system.
export async function GET() {
  const a = await currentAccount();
  if (!isAdmin(a)) return new Response('Not found', { status: 404 });
  const rows = await listFaqs();
  const live = rows.filter((r) => !r.retired_at);
  const md = exportFaqs(live.map(rowToFaq), `Exported ${new Date().toISOString()} by ${a!.email}. ${live.length} live FAQs; retired ones are left out.`);
  return new Response(md, {
    headers: {
      'content-type': 'text/markdown; charset=utf-8',
      'content-disposition': `attachment; filename="emruz-faq-${new Date().toISOString().slice(0, 10)}.md"`,
      'cache-control': 'no-store',
    },
  });
}
