import { Container } from '@/components';
import Link from 'next/link';
import { currentBundle, packTitle } from '@/lib/server/kits/content';
import { holding } from '@/lib/server/kits/sales-core';
import { ownedKits } from '@/lib/server/kits/store';
import { SITE_URL } from '@/lib/server/config';

/** Emruz kits on the account page (#67, #68, #164, #180): kits the account has, billing and plan switches. Connected apps are on /profile. */
export default async function KitsSection({ accountId, readOnly }: { accountId: string; readOnly: boolean }) {
  const [kits, latest] = await Promise.all([
    ownedKits(accountId),
    currentBundle().then((b) => b.ref, () => null),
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

        <p className="text-sm text-body">
          Apps connected to the kits are on{' '}
          <Link href="/profile#apps" className="font-semibold text-primary hover:text-primary-hover">your profile</Link>.
        </p>
      </Container>
    </section>
  );
}
