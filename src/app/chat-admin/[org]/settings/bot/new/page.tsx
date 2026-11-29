import { Container, DetailHeader } from '@/components';
import { orgKbChoices } from '@/modules/chat';
import { Notice, ReauthBanner } from '@/app/admin/motiv/ui';
import { member, orgPath } from '../../../../member';
import BotForm from '../../../../BotForm';

export const metadata = { title: 'Add a bot', robots: { index: false } };

export default async function NewBot({ params, searchParams }: { params: Promise<{ org: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { org } = await params;
  const sp = await searchParams;
  const back = orgPath(org, '/settings/bot/new');
  const { ctx, locked, reauth } = await member(org, back, { owner: true });
  const kbs = await orgKbChoices(ctx);
  return (
    <>
      <DetailHeader breadcrumbs={[{ label: ctx.orgName, href: orgPath(org) }, { label: 'Settings', href: orgPath(org, '/settings') }, { label: 'Add a bot' }]} title="Add a bot" />
      <section className="py-8">
        <Container>
          {reauth && <ReauthBanner next={back} />}
          <Notice msg={sp.msg} error={!!sp.err} />
          <BotForm org={org} bot={null} kbs={kbs} disabled={locked} />
        </Container>
      </section>
    </>
  );
}
