import Link from 'next/link';
import { Container, DetailHeader } from '@/components';
import { orgEntries } from '@/modules/chat';
import { renderMarkdown } from '@/lib/markdown';
import { btn, Notice, ReauthBanner, StatusPill } from '@/app/admin/motiv/ui';
import { kbPath, memberKb, orgPath } from '../../../member';
import { publishAction } from '../../../actions';
import TryBox from '../../../TryBox';

export const metadata = { title: 'Knowledge base', robots: { index: false } };

// A customer knowledge base (#102): entries with the answer under each question, draft changes, publish, try.
export default async function OrgKbPage({ params, searchParams }: { params: Promise<{ org: string; kb: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { org, kb: kbKey } = await params;
  const sp = await searchParams;
  const { ctx, kb, locked, reauth } = await memberKb(org, kbKey, kbPath(org, kbKey));
  const { entries, removed } = await orgEntries(ctx, kb);
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Chat admin', href: '/chat-admin' }, { label: ctx.orgName, href: orgPath(org) }, { label: kb.name }]}
        title={kb.name}
        summary="Edits go to a draft. Publish to make them live; you can roll back to any earlier version."
      />
      <section className="py-8">
        <Container className="space-y-8">
          {reauth && <ReauthBanner next={kbPath(org, kbKey)} />}
          <Notice msg={sp.msg} error={!!sp.err} />
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 p-5 text-sm text-gray-700">
            <p className="mr-auto">
              Live: <strong>{kb.live ?? 'nothing published yet'}</strong>
              {kb.hold && ' (held: the chat answers from this older version)'} ·{' '}
              {kb.draftChanges === 0 ? 'The draft matches the live version.' : `${kb.draftChanges} draft change${kb.draftChanges === 1 ? '' : 's'} waiting.`}
            </p>
            <form action={publishAction}>
              <input type="hidden" name="org" value={org} />
              <input type="hidden" name="kb" value={kbKey} />
              <button disabled={locked || (kb.draftChanges === 0 && !!kb.live)} className="rounded-md bg-blue-600 px-3 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                Publish
              </button>
            </form>
            <Link href={kbPath(org, kbKey, '/new')} className={btn}>New entry</Link>
            <Link href={kbPath(org, kbKey, '/synonyms')} className={btn}>Synonyms</Link>
            <Link href={kbPath(org, kbKey, '/versions')} className={btn}>Versions</Link>
          </div>
          <TryBox org={org} kb={kbKey} />
          {removed.length > 0 && (
            <p className="text-sm text-amber-900">Removed in the draft: {removed.join(', ')}</p>
          )}
          <ul className="divide-y divide-gray-200 rounded-xl border border-gray-200">
            {entries.length === 0 && <li className="p-4 text-sm text-gray-700">No entries yet.</li>}
            {entries.map((e) => (
              <li key={e.key} className="p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={kbPath(org, kbKey, `/entry/${e.key}`)} className="font-semibold text-blue-700 hover:underline">{e.question}</Link>
                  {e.status !== 'live' && <StatusPill tone="warn">{e.status === 'new' ? 'New in draft' : 'Changed in draft'}</StatusPill>}
                  {e.featured && <StatusPill tone="good">Offered first</StatusPill>}
                </div>
                <div className="prose prose-sm mt-1 max-w-none text-gray-700" dangerouslySetInnerHTML={{ __html: renderMarkdown(e.answer) }} />
                <p className="mt-1 font-mono text-xs text-gray-500">
                  {e.key}
                  {e.source_path && ` · ${e.source_path}`}
                  {e.also?.length ? ` · ${e.also.length} other way${e.also.length === 1 ? '' : 's'} to ask` : ''}
                </p>
              </li>
            ))}
          </ul>
        </Container>
      </section>
    </>
  );
}
