import { SaveBar } from '@/components';
import type { OrgSite } from '@/modules/chat';
import { saveSiteAction } from './settings-actions';

const label = 'block text-sm font-medium text-gray-900';
const input = 'mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm';

/** A site's settings (#103). */
export default function SiteForm({ org, site, disabled }: { org: string; site: OrgSite | null; disabled: boolean }) {
  return (
    <form action={saveSiteAction} className="max-w-3xl space-y-5">
      <SaveBar label="Save site" note="The chat uses changes within a minute." disabled={disabled} />
      <input type="hidden" name="org" value={org} />
      {site && <input type="hidden" name="original" value={site.key} />}
      <fieldset disabled={disabled} className="space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="s-key" className={label}>Key</label>
            <input id="s-key" name="key" defaultValue={site?.key} readOnly={!!site} required pattern="[a-z0-9][a-z0-9-]{0,39}" className={`${input} font-mono`} aria-describedby="s-key-help" />
            <p id="s-key-help" className="mt-1 text-xs text-gray-500">Goes in the snippet. It can&apos;t change later.</p>
          </div>
          <div>
            <label htmlFor="s-name" className={label}>Name</label>
            <input id="s-name" name="name" defaultValue={site?.name} required maxLength={80} className={input} />
          </div>
        </div>
        <div>
          <label htmlFor="s-origins" className={label}>Allowed origins</label>
          <textarea id="s-origins" name="origins" rows={3} defaultValue={site?.allowed_origins.join('\n')} placeholder="https://www.example.com" className={`${input} font-mono`} aria-describedby="s-origins-help" />
          <p id="s-origins-help" className="mt-1 text-xs text-gray-500">
            One per line, up to 10: the exact addresses of the sites that show the chat, like https://www.example.com and https://example.com. The chat stays blank anywhere else.
          </p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="s-lead" className={label}>Send leads to</label>
            <input id="s-lead" name="lead_to" type="email" defaultValue={site?.lead_to ?? ''} maxLength={254} className={input} />
          </div>
          <div>
            <label htmlFor="s-privacy" className={label}>Privacy page</label>
            <input id="s-privacy" name="privacy_url" type="url" defaultValue={site?.privacy_url ?? ''} placeholder="https://www.example.com/privacy" className={input} />
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-900">
          <input type="checkbox" name="active" defaultChecked={site?.active ?? true} /> On: the chat shows on this site
        </label>
      </fieldset>
    </form>
  );
}
