import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Container, DetailHeader } from '@/components';
import { orgSite } from '@/modules/chat';
import { btn, Notice, ReauthBanner } from '@/app/admin/motiv/ui';
import { member, orgPath } from '../../../../member';
import SiteForm from '../../../../SiteForm';
import CopySnippet from '../../../../CopySnippet';

export const metadata = { title: 'Site', robots: { index: false } };

export default async function SitePage({ params, searchParams }: { params: Promise<{ org: string; site: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { org, site: key } = await params;
  const sp = await searchParams;
  const back = orgPath(org, `/settings/site/${key}`);
  const { ctx, locked, reauth } = await member(org, back);
  const site = await orgSite(ctx, key);
  if (!site) notFound();
  const owner = ctx.role === 'owner';
  return (
    <>
      <DetailHeader breadcrumbs={[{ label: ctx.orgName, href: orgPath(org) }, { label: 'Settings', href: orgPath(org, '/settings') }, { label: site.name }]} title={site.name} summary="Add the snippet to every page of the site, just before </body>." />
      <section className="py-8">
        <Container className="space-y-6">
          {owner && reauth && <ReauthBanner next={back} />}
          <Notice msg={sp.msg} error={!!sp.err} />
          <CopySnippet snippet={site.snippet} />
          <Link href={orgPath(org, `/settings/site/${key}/routes`)} className={btn}>Which bot answers where</Link>
          <SiteForm org={org} site={site} disabled={!owner || locked} />
        </Container>
      </section>
    </>
  );
}
