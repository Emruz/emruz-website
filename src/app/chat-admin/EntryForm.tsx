'use client';

import { useActionState } from 'react';
import { SaveBar } from '@/components';
import { saveEntryForm, type EntryState, type EntryValues } from './actions';

const label = 'block text-sm font-medium text-heading';
const input = 'mt-1 w-full rounded-lg border border-input px-3 py-2 text-sm';

/** A customer entry (#102): public, no actions. The key is set once. */
export default function EntryForm({ org, kb, original, initial, review, disabled }: { org: string; kb: string; original: string | null; initial: EntryValues; review?: string; disabled: boolean }) {
  const [state, action] = useActionState<EntryState, FormData>(saveEntryForm, { error: null, values: null });
  const v = state.values ?? initial;
  return (
    <form action={action} className="max-w-3xl space-y-5">
      <SaveBar label="Save to draft" note="Saves to the draft. Publish to make it live." disabled={disabled} />
      {state.error && <p role="alert" className="rounded-lg border border-danger-line bg-danger-surface p-3 text-sm text-danger-strong">{state.error}</p>}
      <fieldset disabled={disabled} className="space-y-5">
        <input type="hidden" name="org" value={org} />
        <input type="hidden" name="kb" value={kb} />
        {original && <input type="hidden" name="original" value={original} />}
        {review && <input type="hidden" name="review" value={review} />}
        <div>
          <label htmlFor="e-key" className={label}>Key</label>
          <input id="e-key" name="key" defaultValue={v.key} readOnly={!!original} required pattern="[a-z0-9][a-z0-9-]{0,79}" className={`${input} font-mono`} aria-describedby="e-key-help" />
          <p id="e-key-help" className="mt-1 text-xs text-muted">Lowercase letters, numbers and dashes. It can&apos;t change later.</p>
        </div>
        <div>
          <label htmlFor="e-question" className={label}>Question</label>
          <input id="e-question" name="question" defaultValue={v.question} required maxLength={300} className={input} />
        </div>
        <div>
          <label htmlFor="e-also" className={label}>Other ways to ask it</label>
          <textarea id="e-also" name="also" defaultValue={v.also} rows={3} className={input} aria-describedby="e-also-help" />
          <p id="e-also-help" className="mt-1 text-xs text-muted">One per line, up to 10: the wording your visitors actually use.</p>
        </div>
        <div>
          <label htmlFor="e-answer" className={label}>Answer</label>
          <textarea id="e-answer" name="answer" defaultValue={v.answer} required maxLength={800} rows={5} className={input} aria-describedby="e-answer-help" />
          <p id="e-answer-help" className="mt-1 text-xs text-muted">Markdown, 800 characters at most. Keep it short and link the page with the details.</p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="e-source" className={label}>Page on your site</label>
            <input id="e-source" name="source" defaultValue={v.source} placeholder="/pricing" className={input} />
          </div>
          <div>
            <label htmlFor="e-tags" className={label}>Tags</label>
            <input id="e-tags" name="tags" defaultValue={v.tags} placeholder="price, plans" className={input} />
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-6">
          <label className="flex items-center gap-2 text-sm text-heading">
            <input type="checkbox" name="featured" defaultChecked={v.featured} /> Offer it as a starting question
          </label>
          <div>
            <label htmlFor="e-sort" className={label}>Order</label>
            <input id="e-sort" name="sort" type="number" min={0} max={99999} defaultValue={v.sort} className={`${input} w-28`} />
          </div>
        </div>
      </fieldset>
    </form>
  );
}
