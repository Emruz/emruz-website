import Link from 'next/link';
import { Container, DetailHeader, SaveBar } from '@/components';
import { orgBots, orgKbChoices, orgSites } from '@/modules/chat';
import { btn, Notice, ReauthBanner, StatusPill } from '@/app/admin/motiv/ui';
import { member, orgPath } from '../../member';
import { createKbAction } from '../../settings-actions';
import CopySnippet from '../../CopySnippet';

export const metadata = { title: 'Chat settings', robots: { index: false } };

// Sites, bots and knowledge bases (#103). Owners change them; editors see them.
export default async function OrgSettings({ params, searchParams }: { params: Promise<{ org: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { org } = await params;
  const sp = await searchParams;
  const back = orgPath(org, '/settings');
  const { ctx, locked, reauth } = await member(org, back);
  const owner = ctx.role === 'owner';
  const canAdd = owner && !ctx.suspended;
  const [sites, bots, kbs] = await Promise.all([orgSites(ctx), orgBots(ctx), orgKbChoices(ctx)]);
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Chat admin', href: '/chat-admin' }, { label: ctx.orgName, href: orgPath(org) }, { label: 'Settings' }]}
        title="Settings"
        summary={owner || ctx.suspended ? 'Your sites, which bot answers where, and how each bot looks.' : 'Only owners can change these.'}
      />
      <section className="py-8">
        <Container className="space-y-10">
          {owner && reauth && <ReauthBanner next={back} />}
          <Notice msg={sp.msg} error={!!sp.err} />

          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-heading">Sites</h2>
              {canAdd && <Link href={orgPath(org, '/settings/site/new')} className={btn}>Add a site</Link>}
            </div>
            <ul className="mt-3 divide-y divide-line rounded-xl border border-line">
              {sites.length === 0 && <li className="p-4 text-sm text-body">No sites yet.</li>}
              {sites.map((s) => (
                <li key={s.key} className="space-y-2 p-4 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={orgPath(org, `/settings/site/${s.key}`)} className="font-semibold text-primary hover:underline">{s.name}</Link>
                    {!s.active && <StatusPill tone="warn">Off</StatusPill>}
                    <span className="text-body">
                      {s.allowed_origins.join(', ') || 'no origins yet'} · default bot {s.default_bot ?? 'none'}
                    </span>
                    <Link href={orgPath(org, `/settings/site/${s.key}/routes`)} className="ml-auto text-primary hover:underline">Routes</Link>
                  </div>
                  <CopySnippet snippet={s.snippet} />
                </li>
              ))}
            </ul>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-heading">Bots</h2>
              {canAdd && <Link href={orgPath(org, '/settings/bot/new')} className={btn}>Add a bot</Link>}
            </div>
            <ul className="mt-3 divide-y divide-line rounded-xl border border-line">
              {bots.length === 0 && <li className="p-4 text-sm text-body">No bots yet.</li>}
              {bots.map((b) => (
                <li key={b.key} className="flex flex-wrap items-center gap-2 p-4 text-sm">
                  <Link href={orgPath(org, `/settings/bot/${b.key}`)} className="font-semibold text-primary hover:underline">{b.name}</Link>
                  {!b.active && <StatusPill tone="warn">Off</StatusPill>}
                  <span className="text-body">
                    {b.color ?? 'default color'} · answers from {b.kbs.join(', ') || 'nothing yet'}
                    {b.usedBy.length > 0 && ` · on ${b.usedBy.join(', ')}`}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-heading">Knowledge bases</h2>
            <p className="mt-1 text-sm text-body">{kbs.map((k) => k.name).join(', ') || 'None yet.'}</p>
            {canAdd && (
              <form action={createKbAction} className="mt-3 max-w-2xl space-y-4 rounded-xl border border-line p-5">
                <SaveBar label="Add knowledge base" note="Starts empty: add entries, then publish." disabled={locked} />
                <input type="hidden" name="org" value={org} />
                <fieldset disabled={locked} className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="kb-key" className="block text-sm font-medium text-heading">Key</label>
                    <input id="kb-key" name="key" required pattern="[a-z0-9][a-z0-9-]{0,39}" placeholder="support" className="mt-1 w-full rounded-lg border border-input px-3 py-2 font-mono text-sm" />
                  </div>
                  <div>
                    <label htmlFor="kb-name" className="block text-sm font-medium text-heading">Name</label>
                    <input id="kb-name" name="name" required maxLength={80} placeholder="Support" className="mt-1 w-full rounded-lg border border-input px-3 py-2 text-sm" />
                  </div>
                </fieldset>
              </form>
            )}
          </div>
        </Container>
      </section>
    </>
  );
}
