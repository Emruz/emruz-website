import { Container, DetailHeader } from '@/components';
import { Notice, ReauthBanner } from '@/app/admin/motiv/ui';
import { member, orgPath } from '../../../../member';
import SiteForm from '../../../../SiteForm';

export const metadata = { title: 'Add a site', robots: { index: false } };

export default async function NewSite({ params, searchParams }: { params: Promise<{ org: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { org } = await params;
  const sp = await searchParams;
  const back = orgPath(org, '/settings/site/new');
  const { ctx, locked, reauth } = await member(org, back, { owner: true });
  return (
    <>
      <DetailHeader breadcrumbs={[{ label: ctx.orgName, href: orgPath(org) }, { label: 'Settings', href: orgPath(org, '/settings') }, { label: 'Add a site' }]} title="Add a site" />
      <section className="py-8">
        <Container>
          {reauth && <ReauthBanner next={back} />}
          <Notice msg={sp.msg} error={!!sp.err} />
          <SiteForm org={org} site={null} disabled={locked} />
        </Container>
      </section>
    </>
  );
}
