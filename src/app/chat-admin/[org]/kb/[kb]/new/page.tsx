import { Container, DetailHeader } from '@/components';
import { ReauthBanner } from '@/app/admin/motiv/ui';
import { kbPath, memberKb, orgPath } from '../../../../member';
import EntryForm from '../../../../EntryForm';

export const metadata = { title: 'New entry', robots: { index: false } };

const keyFrom = (q: string) =>
  q
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

// A new entry; from "Answer this" on the review page it starts with the visitor's question.
export default async function OrgNewEntry({ params, searchParams }: { params: Promise<{ org: string; kb: string }>; searchParams: Promise<{ q?: string; norm?: string }> }) {
  const { org, kb: kbKey } = await params;
  const sp = await searchParams;
  const back = kbPath(org, kbKey, '/new');
  const { ctx, kb, locked, reauth } = await memberKb(org, kbKey, back);
  const q = (sp.q ?? '').slice(0, 300);
  return (
    <>
      <DetailHeader breadcrumbs={[{ label: ctx.orgName, href: orgPath(org) }, { label: kb.name, href: kbPath(org, kbKey) }, { label: 'New entry' }]} title="New entry" />
      <section className="py-8">
        <Container>
          {reauth && <ReauthBanner next={back} />}
          <EntryForm
            org={org}
            kb={kbKey}
            original={null}
            disabled={locked}
            review={sp.norm?.slice(0, 300)}
            initial={{ key: keyFrom(q), question: q, also: '', answer: '', source: '', tags: '', featured: false, sort: '100' }}
          />
        </Container>
      </section>
    </>
  );
}
