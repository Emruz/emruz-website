import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Container, DetailHeader } from '@/components';
import { currentVersion, listVersions } from '@/lib/server/kb/store';
import { kbRepo } from '@/lib/server/kb/github';
import { fmtDate } from '@/lib/server/queries';
import { siteSettings } from '@/lib/server/settings';
import { isAdmin, requireAccount } from '@/lib/server/session';
import { StatusPill } from '../../motiv/ui';

export const metadata = { title: 'Knowledge base versions', robots: { index: false } };

// Published knowledge base versions (#98), newest first. Roll back with "Hold the knowledge base at release" on /admin/settings.
export default async function Versions() {
  const account = await requireAccount('/admin/faq/versions');
  if (!isAdmin(account)) notFound();
  const [versions, current, settings] = await Promise.all([listVersions(), currentVersion(), siteSettings()]);
  const repo = kbRepo();
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Knowledge base', href: '/admin/faq' }, { label: 'Versions' }]}
        title="Versions"
        summary="Each version is an emruz-kb release, signed for the apps. To go back to an older one, set it on Site settings under Knowledge base."
      />
      <section className="py-8">
        <Container>
          {settings.kbHold && (
            <p className="mb-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              Held at {settings.kbHold}. <Link href="/admin/settings" className="underline">Clear the hold</Link> to follow new releases.
            </p>
          )}
          {versions.length === 0 ? (
            <p className="text-gray-600">Nothing published yet.</p>
          ) : (
            <ul className="divide-y divide-gray-200 rounded-xl border border-gray-200">
              {versions.map((v) => (
                <li key={v.version} className="p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <a href={`https://github.com/${repo}/releases/tag/${v.version}`} className="font-semibold text-blue-700 hover:underline">{v.version}</a>
                    {v.version === current && <StatusPill tone="good">Live</StatusPill>}
                    {v.problems.length > 0 && <StatusPill tone="warn">{v.problems.length} skipped</StatusPill>}
                  </div>
                  <p className="text-xs text-gray-500">
                    {v.entries} entries · published {v.published_at ? fmtDate(v.published_at) : '-'} · commit <span className="font-mono">{v.commit_sha.slice(0, 7)}</span> · key {v.kid} · sha256 <span className="font-mono">{v.sha256.slice(0, 12)}</span>
                  </p>
                  {v.problems.length > 0 && <ul className="mt-1 list-disc pl-5 text-xs text-red-800">{v.problems.map((x) => <li key={x}>{x}</li>)}</ul>}
                </li>
              ))}
            </ul>
          )}
        </Container>
      </section>
    </>
  );
}
