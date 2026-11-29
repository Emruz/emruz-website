'use client';

import { useActionState } from 'react';
import { SaveBar } from '@/components';
import { saveFaqForm, type FaqFormState, type FaqFormValues } from './actions';

const AUDIENCES = ['public', 'customer', 'partner', 'staff', 'admin'] as const;
const PRODUCTS: [string, string][] = [
  ['website', 'Website chat'],
  ['motiv', 'Motiv'],
  ['motiv-brain', 'Motiv Brain'],
];
const AUDIENCE_HELP: Record<string, string> = {
  public: 'everyone',
  customer: 'signed in',
  partner: 'partner staff',
  staff: 'Emruz staff',
  admin: 'admins',
};
const input = 'mt-1 w-full px-3 py-2 border border-gray-300 rounded-md text-sm';
const label = 'block text-sm font-semibold text-gray-800';

/** Add or edit a knowledge base entry (#97, #98). Saving commits it to the emruz-kb drafts branch. */
export default function FaqForm({ initial, original, done, disabled }: { initial: FaqFormValues; original: string | null; done?: string; disabled?: boolean }) {
  const [state, action, pending] = useActionState<FaqFormState, FormData>(saveFaqForm, { error: null, values: null });
  const v = state.values ?? initial;
  return (
    <form action={action} key={JSON.stringify(v)} className="space-y-5 max-w-3xl">
      <SaveBar label={pending ? 'Saving...' : 'Save to draft'} note="Saves to the emruz-kb draft. Publish a version to make it live." />
      {state.error && <p role="alert" className="p-3 rounded-md border border-red-300 bg-red-50 text-sm text-red-800">{state.error}</p>}
      <fieldset disabled={disabled || pending} className="space-y-5">
        {original && <input type="hidden" name="original" value={original} />}
        {done && <input type="hidden" name="done" value={done} />}
        <div>
          <label htmlFor="faq-key" className={label}>Key</label>
          <input id="faq-key" name="key" defaultValue={v.key} readOnly={!!original} required pattern="[a-z0-9][a-z0-9\-]{0,79}" className={`${input} font-mono ${original ? 'bg-gray-50' : ''}`} aria-describedby="faq-key-help" />
          <p id="faq-key-help" className="mt-1 text-xs text-gray-500">Lowercase letters, numbers and dashes. It can&apos;t change later; the apps match entries by key.</p>
        </div>
        <div>
          <label htmlFor="faq-question" className={label}>Question</label>
          <input id="faq-question" name="question" defaultValue={v.question} required maxLength={300} className={input} />
        </div>
        <div>
          <label htmlFor="faq-also" className={label}>Other ways to ask it</label>
          <textarea id="faq-also" name="also" defaultValue={v.also} rows={3} className={input} aria-describedby="faq-also-help" placeholder={'What does Emruz do?\nWho is Emruz?'} />
          <p id="faq-also-help" className="mt-1 text-xs text-gray-500">
            One per line, up to 10. Add the wording visitors actually use, for example from Review questions, so they get this answer.
          </p>
        </div>
        <div>
          <label htmlFor="faq-answer" className={label}>Answer</label>
          <textarea id="faq-answer" name="answer" defaultValue={v.answer} required maxLength={800} rows={5} className={input} aria-describedby="faq-answer-help" />
          <p id="faq-answer-help" className="mt-1 text-xs text-gray-500">Markdown, 800 characters at most. Keep it short and plain; the source link is added for you.</p>
        </div>
        <fieldset>
          <legend className={label}>Who sees it</legend>
          <div className="mt-1 flex flex-wrap gap-4">
            {AUDIENCES.map((a) => (
              <label key={a} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="audience" value={a} defaultChecked={v.audience.includes(a)} />
                {a} <span className="text-gray-500">({AUDIENCE_HELP[a]})</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className={label}>Used in</legend>
          <div className="mt-1 flex flex-wrap gap-4">
            {PRODUCTS.map(([p, l]) => (
              <label key={p} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="products" value={p} defaultChecked={v.products.includes(p)} />
                {l}
              </label>
            ))}
          </div>
          <p className="mt-1 text-xs text-gray-500">The apps only get entries for everyone or for signed-in customers. Staff, partner and admin entries stay on the website.</p>
        </fieldset>
        <div>
          <label htmlFor="faq-source" className={label}>Source page</label>
          <input id="faq-source" name="source" defaultValue={v.source} placeholder="/motiv#plans" maxLength={200} className={`${input} font-mono`} />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="faq-tags" className={label}>Tags</label>
            <input id="faq-tags" name="tags" defaultValue={v.tags} placeholder="price, plans" className={input} />
            <p className="mt-1 text-xs text-gray-500">Extra single words to match, comma-separated.</p>
          </div>
          <div>
            <label htmlFor="faq-actions" className={label}>Actions</label>
            <input id="faq-actions" name="actions" defaultValue={v.actions} placeholder="motiv-pricing, page:/kits" className={`${input} font-mono`} />
            <p className="mt-1 text-xs text-gray-500">self-assessment, motiv-pricing, kits-pricing, subscriptions, request-call or page:/path.</p>
          </div>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="featured" defaultChecked={v.featured} /> Offer when the chat opens
          </label>
          <div>
            <label htmlFor="faq-sort" className={label}>Order among offered questions</label>
            <input id="faq-sort" name="sort" type="number" min={0} max={10000} defaultValue={v.sort} className={input} />
          </div>
        </div>
      </fieldset>
    </form>
  );
}
