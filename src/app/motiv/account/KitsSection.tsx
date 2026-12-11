import { Container } from '@/components';
import Link from 'next/link';
import { currentBundle, packTitle } from '@/lib/server/kits/content';
import { holding } from '@/lib/server/kits/sales-core';
import { connectedApps, oauthStore, ownedKits } from '@/lib/server/kits/store';
import { fmtDate } from '@/lib/server/queries';
import { SITE_URL } from '@/lib/server/config';
import { revokeApp } from './actions';

/** Emruz kits on the account page (#67, #68, #164): kits the account has, billing and plan switches, and connected MCP apps it can disconnect. */
export default async function KitsSection({ accountId, readOnly, revoked }: { accountId: string; readOnly: boolean; revoked: boolean }) {
  const [kits, apps, latest, limit] = await Promise.all([
    ownedKits(accountId),
    connectedApps(accountId),
    currentBundle().then((b) => b.ref, () => null),
    oauthStore.appLimit!(accountId),
  ]);
  // Bought once at an older release: newer releases come with a subscription (no upgrade plan since #164)
  const behind = latest
    ? [...new Set(kits.map((k) => k.pack))].filter((p) => {
        const h = holding(p, kits, latest);
        return h.state === 'held' && h.own;
      })
    : [];
  const subscribed = kits.some((k) => k.kind === 'subscription' && k.billing);
  return (
    <section id="kits" className="py-10 md:py-12 scroll-mt-20">
      <Container>
        <h2 className="text-2xl font-bold text-heading mb-2">Emruz kits</h2>
        <p className="text-body mb-4 max-w-2xl">
          Connect Claude or another MCP app to <span className="font-mono text-sm text-heading break-all">{SITE_URL}/api/mcp</span> to use the kits.
          Free skills work with any account.
        </p>
        <h3 className="font-semibold text-heading mb-2">Your kits</h3>
        {kits.length ? (
          <ul className="mb-2 space-y-1 text-sm text-heading">
            {kits.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>
                  {packTitle(k.pack)}
                  <span className="text-muted">
                    {' · '}
                    {k.suite ? 'included with Emruz Suite, includes new releases' : k.kind === 'subscription' ? 'subscription, includes new releases' : k.kind === 'lifetime' ? 'lifetime, includes new releases' : k.throughRef ? `up to release ${k.throughRef}` : 'includes new releases'}
                  </span>
                </span>
                {k.billing && !readOnly && (
                  <form action="/api/kits/portal" method="post">
                    <input type="hidden" name="entitlement" value={k.id} />
                    <button className="text-sm font-semibold text-primary hover:text-primary-hover">Manage billing</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mb-2 text-sm text-body">Free skills only.</p>
        )}
        {behind.length > 0 && (
          <p className="mb-2 text-sm text-heading">
            Release {latest} is out. Subscribe to {behind.map(packTitle).join(', ')} to get it and every later release.
          </p>
        )}
        {subscribed && !readOnly && (
          <p className="mb-2 text-sm text-body">To switch kits or move to the Kit Pass, choose Manage billing. Stripe charges or credits the difference.</p>
        )}
        <p className="mb-6 text-sm">
          <Link href="/kits#pricing" className="font-semibold text-primary hover:text-primary-hover">
            {behind.length ? 'Subscribe or buy kits' : 'Buy kits'}
          </Link>
        </p>

        <h3 className="font-semibold text-heading mb-2">Connected apps</h3>
        {limit && (
          <p className="mb-3 text-sm text-body">
            Your lifetime is for one person, with up to {limit.cap} connected {limit.cap === 1 ? 'app' : 'apps'} at a time ({limit.active} now).
            Disconnect one you no longer use to connect another.
          </p>
        )}
        {revoked && <p role="status" className="mb-3 text-sm font-semibold text-success-strong">App disconnected.</p>}
        {apps.length ? (
          <ul className="divide-y divide-line max-w-xl">
            {apps.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-4 py-3">
                <span className="min-w-0">
                  <span className="block font-medium text-heading break-words">{a.clientName || 'Unnamed app'}</span>
                  <span className="block text-sm text-muted break-words">
                    {a.redirectHost} · connected {fmtDate(a.createdAt)}
                    {a.lastUsedAt ? ` · last used ${fmtDate(a.lastUsedAt)}` : ''}
                  </span>
                </span>
                {!readOnly && (
                  <form action={revokeApp}>
                    <input type="hidden" name="grant" value={a.id} />
                    <button className="text-sm font-semibold text-body hover:text-danger-strong whitespace-nowrap">Disconnect</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-body">No apps connected.</p>
        )}
      </Container>
    </section>
  );
}
