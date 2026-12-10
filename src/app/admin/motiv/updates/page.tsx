import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Container, DetailHeader } from '@/components';
import { platformKey, successRate, type Arch, type Target } from '@/lib/server/motiv-updates-core';
import { installCounts, latestUpdate, upgradeCounts } from '@/lib/server/motiv-updates';
import { isAdmin, requireAccount } from '@/lib/server/session';
import { siteSettings } from '@/lib/server/settings';

// Motiv update feed (#166): update checks by version and platform, and upgrade results. Daily totals only.
export const metadata = { title: 'Motiv updates', robots: { index: false } };

const th = 'py-2 pr-4 font-semibold';
const td = 'py-2 pr-4';

export default async function MotivUpdates() {
  const account = await requireAccount('/admin/motiv/updates');
  if (!isAdmin(account)) notFound();
  const [latest, settings, installs, upgrades] = await Promise.all([latestUpdate(), siteSettings(), installCounts(), upgradeCounts()]);
  const min = settings.motivMinVersion ?? (latest.ok ? latest.release.min_version : null);
  const minSource = settings.motivMinVersion ? 'site setting' : 'latest.json';
  const yesterday = installs.reduce((t, r) => t + r.yesterday, 0);
  const plat = (t: string, a: string) => platformKey(t as Target, a as Arch);

  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Admin' }, { label: 'Motiv', href: '/admin/motiv' }, { label: 'Updates' }]}
        title="Motiv updates"
        summary={latest.ok ? `Feed offers ${latest.release.version}` : 'Feed offers no update (answers 204)'}
      />
      <section className="py-8">
        <Container>
          <div className="mb-8 rounded-lg border border-line p-4 text-sm text-body space-y-1">
            <p>
              <span className="font-semibold text-heading">Latest release:</span> {latest.tag ?? 'not found'}
              {latest.ok ? ` · latest.json version ${latest.release.version} · platforms ${Object.keys(latest.release.platforms).sort().join(', ')}` : ` · ${latest.reason}`}
            </p>
            <p>
              <span className="font-semibold text-heading">Minimum version sent:</span> {min ?? '0.0.0'} ({min ? minSource : 'none set'}).{' '}
              <Link href="/admin/settings" className="font-semibold text-primary-hover underline">Change in site settings</Link>
            </p>
            <p>
              <span className="font-semibold text-heading">GitHub token:</span>{' '}
              {process.env.MOTIV_RELEASES_GITHUB_TOKEN ? 'set' : 'not set (anonymous, 60 requests an hour)'}
            </p>
          </div>

          <h2 className="mb-1 font-semibold text-heading">Active installs by version and platform</h2>
          <p className="mb-3 text-sm text-body">
            Update checks per day (UTC). Motiv checks at launch and about once a day while it runs, so yesterday&apos;s checks
            ({yesterday}) roughly track the copies in use. No IP, device or account is stored.
          </p>
          {installs.length === 0 ? (
            <p className="mb-10 text-sm text-body">No update checks in the last 7 days.</p>
          ) : (
            <div className="mb-10 overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="text-left text-muted border-b border-line">
                    <th className={th}>Version</th>
                    <th className={th}>Platform</th>
                    <th className={th}>Today</th>
                    <th className={th}>Yesterday</th>
                    <th className={th}>7 days</th>
                  </tr>
                </thead>
                <tbody>
                  {installs.map((r) => (
                    <tr key={`${r.version}-${r.target}-${r.arch}`} className="border-b border-line">
                      <td className={`${td} font-medium text-heading whitespace-nowrap`}>{r.version}</td>
                      <td className={`${td} whitespace-nowrap`}>{plat(r.target, r.arch)}</td>
                      <td className={td}>{r.today}</td>
                      <td className={td}>{r.yesterday}</td>
                      <td className={`${td} font-semibold text-heading`}>{r.week}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h2 className="mb-1 font-semibold text-heading">Upgrades, last 30 days</h2>
          <p className="mb-3 text-sm text-body">Results Motiv reports after installing an update.</p>
          {upgrades.length === 0 ? (
            <p className="text-sm text-body">No upgrade reports in the last 30 days.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="text-left text-muted border-b border-line">
                    <th className={th}>From</th>
                    <th className={th}>To</th>
                    <th className={th}>Platform</th>
                    <th className={th}>Tier</th>
                    <th className={th}>Success</th>
                    <th className={th}>Failure</th>
                    <th className={th}>Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {upgrades.map((r) => {
                    const rate = successRate(r.success, r.failure);
                    return (
                      <tr key={`${r.from_version}-${r.to_version}-${r.target}-${r.arch}-${r.tier}`} className="border-b border-line">
                        <td className={`${td} whitespace-nowrap`}>{r.from_version}</td>
                        <td className={`${td} font-medium text-heading whitespace-nowrap`}>{r.to_version}</td>
                        <td className={`${td} whitespace-nowrap`}>{plat(r.target, r.arch)}</td>
                        <td className={td}>{r.tier === 'pro' ? 'Pro' : 'Free'}</td>
                        <td className={td}>{r.success}</td>
                        <td className={`${td} ${r.failure ? 'text-danger-strong' : ''}`}>{r.failure}</td>
                        <td className={td}>{rate === null ? '' : `${rate}%`}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Container>
      </section>
    </>
  );
}
