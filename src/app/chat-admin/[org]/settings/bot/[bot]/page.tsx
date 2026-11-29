import { notFound } from 'next/navigation';
import { Container, DetailHeader } from '@/components';
import { orgBots, orgKbChoices } from '@/modules/chat';
import { Notice, ReauthBanner } from '@/app/admin/motiv/ui';
import { member, orgPath } from '../../../../member';
import BotForm from '../../../../BotForm';

export const metadata = { title: 'Bot', robots: { index: false } };

export default async function BotPage({ params, searchParams }: { params: Promise<{ org: string; bot: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { org, bot: key } = await params;
  const sp = await searchParams;
  const back = orgPath(org, `/settings/bot/${key}`);
  const { ctx, locked, reauth } = await member(org, back);
  const [bots, kbs] = await Promise.all([orgBots(ctx), orgKbChoices(ctx)]);
  const bot = bots.find((b) => b.key === key);
  if (!bot) notFound();
  const owner = ctx.role === 'owner';
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: ctx.orgName, href: orgPath(org) }, { label: 'Settings', href: orgPath(org, '/settings') }, { label: bot.name }]}
        title={bot.name}
        summary={bot.usedBy.length ? `Used on ${bot.usedBy.join(', ')}.` : 'Not used on a site yet: pick it in a site\'s routes or as its default.'}
      />
      <section className="py-8">
        <Container>
          {owner && reauth && <ReauthBanner next={back} />}
          <Notice msg={sp.msg} error={!!sp.err} />
          <BotForm org={org} bot={bot} kbs={kbs} disabled={!owner || locked} />
        </Container>
      </section>
    </>
  );
}
