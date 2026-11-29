import { Container, DetailHeader } from '@/components';
import { orgVersions } from '@/modules/chat';
import { fmtDate } from '@/lib/server/queries';
import { btn, Notice, ReauthBanner, StatusPill } from '@/app/admin/motiv/ui';
import { kbPath, memberKb, orgPath } from '../../../../member';
import { holdAction } from '../../../../actions';

function Hold({ org, kb, version, label, locked }: { org: string; kb: string; version: string; label: string; locked: boolean }) {
  return (
    <form action={holdAction}>
      <input type="hidden" name="org" value={org} />
      <input type="hidden" name="kb" value={kb} />
      <input type="hidden" name="version" value={version} />
      <button disabled={locked} className={btn}>{label}</button>
    </form>
  );
}

export const metadata = { title: 'Versions', robots: { index: false } };

// Published versions; any can be served instead of the newest (roll back), and undone.
export default async function OrgVersions({ params, searchParams }: { params: Promise<{ org: string; kb: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { org, kb: kbKey } = await params;
  const sp = await searchParams;
  const back = kbPath(org, kbKey, '/versions');
  const { ctx, kb, locked, reauth } = await memberKb(org, kbKey, back);
  const versions = await orgVersions(ctx, kb);
  return (
    <>
      <DetailHeader breadcrumbs={[{ label: ctx.orgName, href: orgPath(org) }, { label: kb.name, href: kbPath(org, kbKey) }, { label: 'Versions' }]} title="Versions" summary="Roll back by serving an older version. Publishing again serves the new version." />
      <section className="py-8">
        <Container className="space-y-6">
          {reauth && <ReauthBanner next={back} />}
          <Notice msg={sp.msg} error={!!sp.err} />
          {kb.hold && <Hold org={org} kb={kbKey} locked={locked} version="" label="Serve the newest version again" />}
          <ul className="divide-y divide-gray-200 rounded-xl border border-gray-200">
            {versions.length === 0 && <li className="p-4 text-sm text-gray-700">Nothing published yet.</li>}
            {versions.map((v) => (
              <li key={v.version} className="flex flex-wrap items-center gap-3 p-4 text-sm">
                <span className="font-semibold">{v.version}</span>
                {v.version === kb.live && <StatusPill tone="good">Live</StatusPill>}
                <span className="mr-auto text-gray-600">
                  {fmtDate(v.published_at)} · {v.entries} entries{v.published_by && ` · ${v.published_by.replace(/^member:/, '')}`}
                </span>
                {v.version !== kb.live && <Hold org={org} kb={kbKey} locked={locked} version={v.version} label="Serve this version" />}
              </li>
            ))}
          </ul>
        </Container>
      </section>
    </>
  );
}
