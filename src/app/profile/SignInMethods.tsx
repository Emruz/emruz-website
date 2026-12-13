import { db } from '@/lib/server/db';
import { PROVIDERS, providerConfigured, providerLabel } from '@/lib/server/oauth';
import { unlinkIdentity } from './connections';

const providerNames: Record<string, string> = { ...providerLabel, email: 'Email link' };

/** How this person signs in (Google, Microsoft, email link), on the profile (#180). The last method can't be unlinked. */
export default async function SignInMethods({ accountId, readOnly }: { accountId: string; readOnly: boolean }) {
  const identities = await db()<{ id: string; provider: string; email: string | null }[]>`
    select id, provider, email from identities where account_id = ${accountId} order by linked_at`;
  const linkable = PROVIDERS.filter((p) => providerConfigured(p) && !identities.some((i) => i.provider === p));
  return (
    <div id="signin" className="rounded-xl border border-line bg-page p-6 scroll-mt-20">
      <h2 className="text-lg font-semibold text-heading">Sign-in methods</h2>
      <ul className="mt-3 divide-y divide-line">
        {identities.map((i) => (
          <li key={i.id} className="flex items-center justify-between gap-4 py-3">
            <span className="min-w-0 break-words">
              <span className="font-medium text-heading">{providerNames[i.provider] ?? i.provider}</span>
              {i.email && <span className="text-sm text-muted"> · {i.email}</span>}
            </span>
            {identities.length > 1 && !readOnly && (
              <form action={unlinkIdentity}>
                <input type="hidden" name="identity" value={i.id} />
                <button className="text-sm font-semibold text-body hover:text-danger-strong">Unlink</button>
              </form>
            )}
          </li>
        ))}
      </ul>
      {linkable.length > 0 && !readOnly && (
        <div className="mt-4 flex flex-wrap gap-3">
          {linkable.map((p) => (
            <a
              key={p}
              href={`/auth/${p}?link=1&next=/profile%23signin`}
              className="px-4 py-2 rounded-lg font-semibold border border-input bg-page text-heading hover:bg-surface"
            >
              Link {providerLabel[p]}
            </a>
          ))}
        </div>
      )}
      <form action="/auth/signout" method="post" className="mt-6">
        <button className="text-sm font-semibold text-body hover:text-heading">Sign out</button>
      </form>
    </div>
  );
}
