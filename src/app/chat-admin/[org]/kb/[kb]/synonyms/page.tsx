import { Container, DetailHeader, SaveBar } from '@/components';
import { orgSynonyms } from '@/modules/chat';
import { Notice, ReauthBanner } from '@/app/admin/motiv/ui';
import { kbPath, memberKb, orgPath } from '../../../../member';
import { saveSynonymsAction } from '../../../../actions';

export const metadata = { title: 'Synonyms', robots: { index: false } };

export default async function OrgSynonyms({ params, searchParams }: { params: Promise<{ org: string; kb: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { org, kb: kbKey } = await params;
  const sp = await searchParams;
  const back = kbPath(org, kbKey, '/synonyms');
  const { ctx, kb, locked, reauth } = await memberKb(org, kbKey, back);
  const text = await orgSynonyms(ctx, kb);
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: ctx.orgName, href: orgPath(org) }, { label: kb.name, href: kbPath(org, kbKey) }, { label: 'Synonyms' }]}
        title="Synonyms"
        summary="One line per word: the word, a colon, then words that mean the same, separated by commas. A word matched through a synonym counts half."
      />
      <section className="py-8">
        <Container>
          {reauth && <ReauthBanner next={back} />}
          <Notice msg={sp.msg} error={!!sp.err} />
          <form action={saveSynonymsAction} className="max-w-3xl space-y-4">
            <SaveBar label="Save to draft" note="Saves to the draft. Publish to make it live." disabled={locked} />
            <input type="hidden" name="org" value={org} />
            <input type="hidden" name="kb" value={kbKey} />
            <label htmlFor="syn" className="block text-sm font-medium text-gray-900">Synonyms</label>
            <textarea id="syn" name="synonyms" defaultValue={text} rows={16} disabled={locked} placeholder="price: cost, costs, pricing" className="w-full rounded-md border border-gray-300 px-3 py-2 font-mono text-sm" />
          </form>
        </Container>
      </section>
    </>
  );
}
