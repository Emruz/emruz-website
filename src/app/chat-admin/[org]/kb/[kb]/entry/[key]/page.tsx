import { notFound } from 'next/navigation';
import { Container, DetailHeader } from '@/components';
import { orgEntry } from '@/modules/chat';
import { danger, Notice, ReauthBanner } from '@/app/admin/motiv/ui';
import { kbPath, memberKb, orgPath } from '../../../../../member';
import { removeEntryAction } from '../../../../../actions';
import EntryForm from '../../../../../EntryForm';

export const metadata = { title: 'Edit entry', robots: { index: false } };

export default async function OrgEntryPage({ params, searchParams }: { params: Promise<{ org: string; kb: string; key: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { org, kb: kbKey, key } = await params;
  const sp = await searchParams;
  const back = kbPath(org, kbKey, `/entry/${key}`);
  const { ctx, kb, locked, reauth } = await memberKb(org, kbKey, back);
  const { draft, live } = await orgEntry(ctx, kb, key);
  const e = draft ?? live;
  if (!e) notFound();
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: ctx.orgName, href: orgPath(org) }, { label: kb.name, href: kbPath(org, kbKey) }, { label: key }]}
        title={e.question}
        summary={!draft ? 'Removed in the draft.' : !live ? 'New in the draft.' : JSON.stringify(draft) === JSON.stringify(live) ? 'Live as shown.' : 'Changed in the draft.'}
      />
      <section className="py-8">
        <Container>
          {reauth && <ReauthBanner next={back} />}
          <Notice msg={sp.msg} error={!!sp.err} />
          <EntryForm
            org={org}
            kb={kbKey}
            original={e.key}
            disabled={locked}
            initial={{
              key: e.key, question: e.question, also: (e.also ?? []).join('\n'), answer: e.answer, source: e.source_path ?? '',
              tags: e.tags.join(', '), featured: e.featured, sort: String(e.sort),
            }}
          />
          {draft && (
            <form action={removeEntryAction} className="mt-10 max-w-3xl border-t border-gray-200 pt-6">
              <input type="hidden" name="org" value={org} />
              <input type="hidden" name="kb" value={kbKey} />
              <input type="hidden" name="key" value={e.key} />
              <button disabled={locked} className={danger}>Remove from the draft</button>
            </form>
          )}
        </Container>
      </section>
    </>
  );
}
