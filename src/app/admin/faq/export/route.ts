import { exportFaqs } from '@/lib/server/chat/core';
import { DRAFT, toFaq } from '@/lib/server/kb/core';
import { currentVersion, entriesOf } from '@/lib/server/kb/store';
import { currentAccount, isAdmin } from '@/lib/server/session';

// The knowledge base as one Markdown file (#97, #98): the live version, or ?version=draft.
export async function GET(req: Request) {
  const a = await currentAccount();
  if (!isAdmin(a)) return new Response('Not found', { status: 404 });
  const version = new URL(req.url).searchParams.get('version') === DRAFT ? DRAFT : await currentVersion();
  if (!version) return new Response('Nothing published yet', { status: 404 });
  const entries = await entriesOf(version);
  const md = exportFaqs(entries.map(toFaq), `Version ${version}, exported ${new Date().toISOString()} by ${a!.email}. ${entries.length} entries.`);
  return new Response(md, {
    headers: {
      'content-type': 'text/markdown; charset=utf-8',
      'content-disposition': `attachment; filename="emruz-kb-${version}.md"`,
      'cache-control': 'no-store',
    },
  });
}
