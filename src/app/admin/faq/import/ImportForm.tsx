'use client';

import { useActionState, useState } from 'react';
import { SaveBar } from '@/components';
import { importFaqsForm, type ImportState } from '../actions';

const start: ImportState = { stage: 'start', text: '', problems: [], add: [], change: [], same: 0, message: null };

/** Import a knowledge base export (#97, #98) into the draft: preview what changes, then apply. */
export default function ImportForm({ disabled }: { disabled?: boolean }) {
  const [state, action, pending] = useActionState<ImportState, FormData>(importFaqsForm, start);
  const [text, setText] = useState('');
  const preview = state.stage === 'preview';
  const shown = preview ? state.text : text;
  return (
    <div className="max-w-3xl space-y-6">
      {state.message && <p role="status" className="p-3 rounded-lg border border-success-line bg-success-surface text-sm text-success-strong">{state.message}</p>}
      {state.problems.length > 0 && (
        <div role="alert" className="p-3 rounded-lg border border-danger-line bg-danger-surface text-sm text-danger-strong">
          <p className="font-semibold">Nothing imported. Fix these first:</p>
          <ul className="mt-1 list-disc pl-5">{state.problems.slice(0, 30).map((p) => <li key={p}>{p}</li>)}</ul>
        </div>
      )}
      {preview ? (
        <form action={action} className="space-y-4">
          <SaveBar label={pending ? 'Importing...' : 'Apply import'} note="Imported entries are saved to the draft." />
          <input type="hidden" name="text" value={state.text} />
          <input type="hidden" name="apply" value="1" />
          <div className="rounded-lg border border-line p-4 text-sm">
            <p><strong>{state.add.length}</strong> new: {state.add.join(', ') || 'none'}</p>
            <p className="mt-1"><strong>{state.change.length}</strong> changed: {state.change.join(', ') || 'none'}</p>
            <p className="mt-1"><strong>{state.same}</strong> unchanged</p>
          </div>
          <button type="button" onClick={() => window.location.reload()} className="text-sm text-body underline">Start over</button>
        </form>
      ) : (
        <form action={action} className="space-y-4">
          <SaveBar label={pending ? 'Checking...' : 'Preview import'} note="Nothing changes until you apply the preview." />
          <fieldset disabled={disabled || pending} className="space-y-4">
            <div>
              <label htmlFor="faq-file" className="block text-sm font-semibold text-heading">Markdown file</label>
              <input
                id="faq-file"
                type="file"
                accept=".md,text/markdown,text/plain"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f && f.size <= 1_000_000) setText(await f.text());
                }}
                className="mt-1 text-sm"
              />
            </div>
            <div>
              <label htmlFor="faq-text" className="block text-sm font-semibold text-heading">Or paste it</label>
              <textarea id="faq-text" name="text" value={shown} onChange={(e) => setText(e.target.value)} rows={14} className="mt-1 w-full px-3 py-2 border border-input rounded-full font-mono text-xs" />
            </div>
          </fieldset>
        </form>
      )}
    </div>
  );
}
