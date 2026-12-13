import { connectedApps, oauthStore } from '@/lib/server/kits/store';
import { fmtDate } from '@/lib/server/queries';
import { revokeApp } from './connections';

/** Apps this person connected to the Emruz kits (MCP grants), on the profile (#180). Disconnecting ends the grant at once. */
export default async function ConnectedApps({ accountId, readOnly, revoked }: { accountId: string; readOnly: boolean; revoked: boolean }) {
  const [apps, limit] = await Promise.all([connectedApps(accountId), oauthStore.appLimit!(accountId)]);
  return (
    <div id="apps" className="rounded-xl border border-line bg-page p-6 scroll-mt-20">
      <h2 className="text-lg font-semibold text-heading">Connected apps</h2>
      <p className="mt-1 text-sm text-body">Claude and other apps you signed in to the Emruz kits with this account.</p>
      {limit && (
        <p className="mt-2 text-sm text-body">
          Your kits lifetime is for one person, with up to {limit.cap} connected {limit.cap === 1 ? 'app' : 'apps'} at a time ({limit.active} now).
          Disconnect one you no longer use to connect another.
        </p>
      )}
      {revoked && <p role="status" className="mt-2 text-sm font-semibold text-success-strong">App disconnected.</p>}
      {apps.length ? (
        <ul className="mt-3 divide-y divide-line">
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
        <p className="mt-3 text-sm text-body">No apps connected.</p>
      )}
    </div>
  );
}
