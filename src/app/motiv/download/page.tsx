import Link from 'next/link';
import { headers } from 'next/headers';
import { Download as DownloadIcon } from 'lucide-react';
import { DetailHeader, Container } from '@/components';
import { MOTIV_RELEASES_URL } from '@/content/products';
import { MOTIV_BELOW_MINIMUM, MOTIV_REQUIREMENTS, MOTIV_SYSTEMS } from '@/content/motiv-requirements';
import { detectPlatform, formatSize, MAC_ARCH_LABEL, PLATFORM_LABEL, type Platform } from '@/lib/motiv-downloads';
import { latestMotivRelease } from '@/lib/server/releases';
import { siteSettings } from '@/lib/server/settings';
import { pageMetadata } from '@/lib/metadata';

export const metadata = pageMetadata({
  title: 'Download Motiv',
  description: 'Download Motiv for Mac, Windows or Linux and unlock Motiv Pro.',
});

const PLATFORMS: Platform[] = ['mac', 'windows', 'linux'];

const INSTALL: Record<Platform, string[]> = {
  mac: [
    'Open the downloaded file (it ends in .dmg) from your Downloads folder.',
    'Drag the Motiv icon into the Applications folder.',
    'Open Motiv from Applications or Launchpad.',
  ],
  windows: [
    'Open the downloaded file (it ends in -setup.exe) from your Downloads folder.',
    'Follow the installer and choose Install.',
    'Open Motiv from the Start menu.',
  ],
  linux: [
    'Right-click the downloaded .AppImage file, open Properties and allow it to run as a program.',
    'Double-click it to open Motiv.',
  ],
};

export default async function DownloadPage({ searchParams }: { searchParams: Promise<{ os?: string }> }) {
  const sp = await searchParams;
  const chosen = PLATFORMS.find((p) => p === sp.os);
  const detected = detectPlatform((await headers()).get('user-agent'));
  const platform = chosen ?? detected;
  const release = await latestMotivRelease();
  const main = platform && release ? release.primary[platform] : undefined;
  const others = PLATFORMS.filter((p) => p !== platform);
  const { motivWindowsSigned } = await siteSettings();
  // The browser can't tell an Intel Mac from Apple Silicon, so offer each Mac build unless there's a universal one
  const macChoices =
    platform === 'mac' && release && !release.mac.some((d) => d.arch === 'universal') && release.mac.length > 1
      ? release.mac
      : [];

  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Motiv', href: '/motiv' }, { label: 'Download' }]}
        title="Download Motiv"
        summary="Install Motiv on your computer, then unlock Pro with your subscription. It takes about two minutes."
      />
      <section className="py-10 md:py-12">
        <Container>
          <div className="max-w-2xl space-y-10">
            <div>
              <h2 className="text-xl font-bold text-heading mb-4">1. Download</h2>
              {!release && (
                <p className="text-body">
                  The download list is not available right now.{' '}
                  <a href={MOTIV_RELEASES_URL} className="text-primary font-semibold">Open the release page</a> and choose the
                  file ending in <strong>aarch64.dmg</strong> for an Apple Silicon Mac, <strong>x64.dmg</strong> for an Intel Mac, or{' '}
                  <strong>-setup.exe</strong> for Windows.
                </p>
              )}
              {release && !platform && (
                <div className="space-y-3">
                  <p className="text-body">Motiv runs on a computer. Open this page on your Mac or PC, or choose one:</p>
                  <div className="flex flex-wrap gap-3">
                    {PLATFORMS.map((p) => (
                      <Link key={p} href={`/motiv/download?os=${p}`} className="px-5 py-3 rounded-lg border border-input font-semibold text-heading hover:bg-surface">
                        {PLATFORM_LABEL[p]}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
              {release && macChoices.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row flex-wrap gap-3">
                    {macChoices.map((d) => (
                      <a
                        key={d.name}
                        href={d.url}
                        className="inline-flex items-center gap-3 bg-primary text-on-primary px-6 py-4 rounded-xl text-lg font-semibold hover:bg-primary-hover transition-colors"
                      >
                        <DownloadIcon className="w-6 h-6" />
                        <span>
                          Download for {MAC_ARCH_LABEL[d.arch!]} Mac
                          <span className="block text-sm font-normal">
                            {d.arch === 'intel' ? 'Intel processor' : 'M1 or later'} · {formatSize(d.size)}
                          </span>
                        </span>
                      </a>
                    ))}
                  </div>
                  <p className="text-sm text-body">
                    Not sure which Mac you have? Open the Apple menu and choose <strong>About This Mac</strong>. If it lists a{' '}
                    <strong>Chip</strong> (Apple M1, M2 or later), choose Apple Silicon. If it lists a <strong>Processor</strong>{' '}
                    (Intel), choose Intel.
                  </p>
                  <p className="text-sm text-muted">Motiv {release.version}</p>
                </div>
              )}
              {release && platform && main && macChoices.length === 0 && (
                <div className="space-y-3">
                  <a
                    href={main.url}
                    className="inline-flex items-center gap-3 bg-primary text-on-primary px-8 py-4 rounded-xl text-lg font-semibold hover:bg-primary-hover transition-colors"
                  >
                    <DownloadIcon className="w-6 h-6" />
                    Download for {main.label}
                  </a>
                  <p className="text-sm text-muted">
                    Motiv {release.version} · {formatSize(main.size)}
                    {main.arch && main.arch !== 'universal' && ` · For ${MAC_ARCH_LABEL[main.arch]} Macs only`}
                  </p>
                </div>
              )}
              {release && platform && (main || macChoices.length > 0) && (
                <p className="mt-3 text-sm text-body">
                  Not on {PLATFORM_LABEL[platform]}?{' '}
                  {others.map((p, i) => (
                    <span key={p}>
                      {i > 0 && ' or '}
                      <Link href={`/motiv/download?os=${p}`} className="text-primary font-semibold">
                        {PLATFORM_LABEL[p]}
                      </Link>
                    </span>
                  ))}
                </p>
              )}
              <p className="mt-3 text-sm text-body">
                Needs 8 GB of memory or more.{' '}
                <a href="#requirements" className="text-primary font-semibold">See system requirements</a>
              </p>
            </div>

            {platform && (
              <div>
                <h2 className="text-xl font-bold text-heading mb-4">2. Install</h2>
                <ol className="list-decimal pl-5 space-y-2 text-body">
                  {INSTALL[platform].map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ol>
                {platform === 'windows' && !motivWindowsSigned && (
                  <p role="note" className="mt-4 rounded-lg border border-warning-line bg-warning-surface p-4 text-sm text-warning-strong">
                    Windows may show <strong>Windows protected your PC</strong> because the installer is not code-signed yet. If you downloaded it from this page, choose{' '}
                    <strong>More info</strong>, then{' '}
                    <strong>Run anyway</strong>.
                  </p>
                )}
              </div>
            )}

            <div>
              <h2 className="text-xl font-bold text-heading mb-4">{platform ? '3.' : '2.'} Unlock Motiv Pro</h2>
              <ol className="list-decimal pl-5 space-y-2 text-body">
                <li>In Motiv, open <strong>Settings</strong> and then <strong>License</strong>.</li>
                <li>Choose <strong>Register this computer</strong>. Motiv shows a short code and opens your browser.</li>
                <li>
                  Sign in at <Link href="/activate" className="text-primary font-semibold">emruz.com/activate</Link> with the email
                  your subscription was sent to, enter the code, and choose Approve.
                </li>
              </ol>
              <p className="mt-3 text-body">
                Prefer not to sign in? Paste the subscription ID from your email into Motiv instead. It starts with MOTIV-.
              </p>
              <p className="mt-3 text-body">
                No subscription yet? <Link href="/motiv#plans" className="text-primary font-semibold">See plans</Link>. Stuck?{' '}
                <Link href="/contact?topic=motiv" className="text-primary font-semibold">Contact us</Link>.
              </p>
            </div>

            <div id="requirements" className="scroll-mt-24">
              <h2 className="text-xl font-bold text-heading mb-4">System requirements</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="border-b border-line text-heading">
                      <th scope="col" className="py-2 pr-3 font-semibold"><span className="sr-only">Requirement</span></th>
                      <th scope="col" className="py-2 pr-3 font-semibold">Minimum</th>
                      <th scope="col" className="py-2 font-semibold">Recommended</th>
                    </tr>
                  </thead>
                  <tbody className="text-body">
                    {MOTIV_REQUIREMENTS.map((r) => (
                      <tr key={r.label} className="border-b border-line">
                        <th scope="row" className="py-2 pr-3 font-semibold text-heading">{r.label}</th>
                        <td className="py-2 pr-3">{r.minimum}</td>
                        <td className="py-2">{r.recommended}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="mt-4 space-y-1 text-sm text-body">
                {MOTIV_SYSTEMS.map((o) => (
                  <li key={o.name}>
                    <strong className="text-heading">{o.name}:</strong> {o.versions}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm text-body">{MOTIV_BELOW_MINIMUM}</p>
            </div>

            {release && release.all.length > 0 && (
              <details className="rounded-xl border border-line p-4">
                <summary className="cursor-pointer font-semibold text-heading">Other downloads</summary>
                <ul className="mt-3 space-y-2 text-sm">
                  {release.all.map((d) => (
                    <li key={d.name} className="flex flex-wrap justify-between gap-2">
                      <a href={d.url} className="text-primary font-semibold">{d.kind}</a>
                      <span className="text-muted">{formatSize(d.size)}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-sm text-muted">
                  Checksums and older versions are on the <a href={MOTIV_RELEASES_URL} className="text-primary">release page</a>.
                </p>
              </details>
            )}
          </div>
        </Container>
      </section>
    </>
  );
}
