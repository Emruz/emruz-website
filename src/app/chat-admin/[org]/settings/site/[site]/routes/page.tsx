import { notFound } from 'next/navigation';
import { Container, DetailHeader, SaveBar } from '@/components';
import { cleanPath, orgBots, orgSite, siteRoutes, whichBot } from '@/modules/chat';
import { btn, Notice, ReauthBanner } from '@/app/admin/motiv/ui';
import { member, orgPath } from '../../../../../member';
import { saveRoutesAction } from '../../../../../settings-actions';

export const metadata = { title: 'Routes', robots: { index: false } };

const input = 'w-full rounded-md border border-gray-300 px-2 py-2 text-sm';

// Which bot answers on which pages of a site (#103): rules in order, then the default.
export default async function RoutesPage({ params, searchParams }: { params: Promise<{ org: string; site: string }>; searchParams: Promise<{ msg?: string; err?: string; path?: string }> }) {
  const { org, site: key } = await params;
  const sp = await searchParams;
  const back = orgPath(org, `/settings/site/${key}/routes`);
  const { ctx, locked, reauth } = await member(org, back);
  const site = await orgSite(ctx, key);
  if (!site) notFound();
  const owner = ctx.role === 'owner';
  const [rules, bots] = await Promise.all([siteRoutes(ctx, key), orgBots(ctx)]);
  const active = bots.filter((b) => b.active);
  const rows = [...rules, ...Array.from({ length: 3 }, () => ({ match: 'prefix' as const, path: '', bot: '' }))];
  const tested = sp.path !== undefined ? cleanPath(sp.path) : null;
  const answer = tested ? await whichBot(ctx, site, tested) : null;
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: ctx.orgName, href: orgPath(org) }, { label: 'Settings', href: orgPath(org, '/settings') }, { label: site.name, href: orgPath(org, `/settings/site/${key}`) }, { label: 'Routes' }]}
        title="Which bot answers where"
        summary="The first matching rule picks the bot; pages no rule matches get the default. A prefix like /support also covers /support/billing. A pattern uses * within one part of the path and ** across parts, like /docs/*/install."
      />
      <section className="py-8">
        <Container className="space-y-8">
          {owner && reauth && <ReauthBanner next={back} />}
          <Notice msg={sp.msg} error={!!sp.err} />

          <form method="get" className="flex max-w-2xl flex-wrap items-end gap-2 rounded-xl border border-gray-200 p-5">
            <div className="min-w-0 flex-1">
              <label htmlFor="t-path" className="block text-sm font-medium text-gray-900">Which bot answers on this path?</label>
              <input id="t-path" name="path" defaultValue={sp.path ?? ''} placeholder="/support/billing" className={`${input} mt-1 font-mono`} />
            </div>
            <button className={btn}>Check</button>
            {sp.path !== undefined && (
              <p role="status" className="basis-full text-sm text-gray-800">
                {!tested ? 'That isn\'t a path: start with /.' : answer ? <>On <span className="font-mono">{tested}</span>: <strong>{bots.find((b) => b.key === answer)?.name ?? answer}</strong></> : 'No bot answers there: set a default.'}
              </p>
            )}
          </form>

          <form action={saveRoutesAction} className="space-y-4">
            <SaveBar label="Save routes" note="Rules are checked in order. The chat uses changes within a minute." disabled={!owner || locked} />
            <input type="hidden" name="org" value={org} />
            <input type="hidden" name="site" value={key} />
            <input type="hidden" name="rows" value={rows.length} />
            <fieldset disabled={!owner || locked} className="space-y-4">
              <div className="max-w-sm">
                <label htmlFor="r-default" className="block text-sm font-medium text-gray-900">Default bot</label>
                <select id="r-default" name="default_bot" defaultValue={site.default_bot ?? ''} className={`${input} mt-1`}>
                  <option value="">None</option>
                  {active.map((b) => <option key={b.key} value={b.key}>{b.name}</option>)}
                </select>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[36rem] text-sm">
                  <thead>
                    <tr className="text-left text-gray-600">
                      <th className="w-20 p-2 font-medium">Order</th>
                      <th className="w-32 p-2 font-medium">Match</th>
                      <th className="p-2 font-medium">Path</th>
                      <th className="w-44 p-2 font-medium">Bot</th>
                      <th className="w-20 p-2 font-medium">Remove</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={i} className="border-t border-gray-200">
                        <td className="p-2">
                          <label htmlFor={`o${i}`} className="sr-only">Order of rule {i + 1}</label>
                          <input id={`o${i}`} name={`order${i}`} type="number" min={1} max={9999} defaultValue={(i + 1) * 10} className={input} />
                        </td>
                        <td className="p-2">
                          <label htmlFor={`m${i}`} className="sr-only">Match of rule {i + 1}</label>
                          <select id={`m${i}`} name={`match${i}`} defaultValue={r.match} className={input}>
                            <option value="prefix">Prefix</option>
                            <option value="pattern">Pattern</option>
                          </select>
                        </td>
                        <td className="p-2">
                          <label htmlFor={`p${i}`} className="sr-only">Path of rule {i + 1}</label>
                          <input id={`p${i}`} name={`path${i}`} defaultValue={r.path} placeholder="/support" maxLength={201} className={`${input} font-mono`} />
                        </td>
                        <td className="p-2">
                          <label htmlFor={`b${i}`} className="sr-only">Bot of rule {i + 1}</label>
                          <select id={`b${i}`} name={`bot${i}`} defaultValue={r.bot} className={input}>
                            <option value="">Choose</option>
                            {active.map((b) => <option key={b.key} value={b.key}>{b.name}</option>)}
                          </select>
                        </td>
                        <td className="p-2 text-center">
                          {r.path && (
                            <>
                              <label htmlFor={`x${i}`} className="sr-only">Remove rule {i + 1}</label>
                              <input id={`x${i}`} name={`remove${i}`} type="checkbox" />
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-gray-500">Change the order numbers to move a rule; rules are saved in that order. Three empty rows are for new rules.</p>
            </fieldset>
          </form>
        </Container>
      </section>
    </>
  );
}
