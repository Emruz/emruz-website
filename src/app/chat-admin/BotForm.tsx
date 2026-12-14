import { SaveBar } from '@/components';
import type { OrgBot } from '@/modules/chat';
import { saveBotAction } from './settings-actions';

const label = 'block text-sm font-medium text-heading';
const input = 'mt-1 w-full rounded-lg border border-input px-3 py-2 text-sm';

/** A bot's settings (#103): how it looks and what it answers from, in order. */
export default function BotForm({ org, bot, kbs, disabled }: { org: string; bot: OrgBot | null; kbs: { key: string; name: string }[]; disabled: boolean }) {
  return (
    <form action={saveBotAction} className="max-w-3xl space-y-5">
      <SaveBar label="Save bot" note="The chat uses changes within a minute." disabled={disabled} />
      <input type="hidden" name="org" value={org} />
      {bot && <input type="hidden" name="original" value={bot.key} />}
      <fieldset disabled={disabled} className="space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="b-key" className={label}>Key</label>
            <input id="b-key" name="key" defaultValue={bot?.key} readOnly={!!bot} required pattern="[a-z0-9][a-z0-9-]{0,39}" className={`${input} font-mono`} aria-describedby="b-key-help" />
            <p id="b-key-help" className="mt-1 text-xs text-muted">Used by routes and data-bot. It can&apos;t change later.</p>
          </div>
          <div>
            <label htmlFor="b-name" className={label}>Name</label>
            <input id="b-name" name="name" defaultValue={bot?.name} required maxLength={60} placeholder="Support" className={input} aria-describedby={bot?.shownName ? 'b-name-help' : undefined} />
            {bot?.shownName && (
              <p id="b-name-help" className="mt-1 text-xs text-muted">
                The chat shows {bot.shownName}, the assistant name from emruz-brand, because this bot is the site&apos;s default. This name is used only here.
              </p>
            )}
          </div>
        </div>
        <div>
          <label htmlFor="b-greeting" className={label}>Greeting</label>
          <input id="b-greeting" name="greeting" defaultValue={bot?.greeting ?? ''} maxLength={300} placeholder="Ask about your account or billing." className={input} />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="b-launcher" className={label}>Button text</label>
            <input id="b-launcher" name="launcher" defaultValue={bot?.launcher ?? ''} maxLength={30} placeholder="Questions?" className={input} />
          </div>
          <div>
            <label htmlFor="b-color" className={label}>Color</label>
            <input id="b-color" name="color" type="color" defaultValue={bot?.color ?? '#2563eb'} className="mt-1 h-10 w-20 rounded-lg border border-input" />
          </div>
        </div>
        <fieldset>
          <legend className={label}>Answers from, in order</legend>
          <p className="mt-1 text-xs text-muted">The first knowledge base that has an answer wins.</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i}>
                <label htmlFor={`b-kb${i}`} className="sr-only">Knowledge base {i + 1}</label>
                <select id={`b-kb${i}`} name={`kb${i + 1}`} defaultValue={bot?.kbs[i] ?? ''} className={input}>
                  <option value="">{i === 0 ? 'Choose a knowledge base' : 'None'}</option>
                  {kbs.map((k) => <option key={k.key} value={k.key}>{i + 1}. {k.name}</option>)}
                </select>
              </div>
            ))}
          </div>
        </fieldset>
        <label className="flex items-center gap-2 text-sm text-heading">
          <input type="checkbox" name="active" defaultChecked={bot?.active ?? true} /> On
        </label>
      </fieldset>
    </form>
  );
}
