'use client';

import { useActionState } from 'react';
import { tryAction, type TryState } from './actions';

type Answer = NonNullable<TryState['live']>['answer'];

function Result({ title, answer }: { title: string; answer: Answer }) {
  return (
    <div className="rounded-lg border border-gray-200 p-3 text-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{title}</p>
      {answer.kind === 'faq' && (
        <>
          <p className="mt-1 font-semibold text-gray-900">{answer.question}</p>
          <p className="font-mono text-xs text-gray-500">{answer.key} · confidence {answer.confidence}</p>
        </>
      )}
      {answer.kind === 'page' && <p className="mt-1">Page {answer.path}</p>}
      {answer.kind === 'none' && <p className="mt-1 text-amber-800">No answer (confidence {answer.confidence})</p>}
    </div>
  );
}

/** Ask the live version and the draft the same question, to check a change before publishing (#102). */
export default function TryBox({ org, kb }: { org: string; kb: string }) {
  const [state, action, pending] = useActionState<TryState, FormData>(tryAction, { q: '', live: null, draft: null });
  return (
    <div className="rounded-xl border border-gray-200 p-5">
      <form action={action} className="flex flex-wrap gap-2">
        <input type="hidden" name="org" value={org} />
        <input type="hidden" name="kb" value={kb} />
        <label htmlFor="try-q" className="sr-only">Question to try</label>
        <input id="try-q" name="q" defaultValue={state.q} maxLength={300} placeholder="Try a question against the live version and the draft" className="min-w-0 flex-1 rounded-md border border-gray-300 px-3 py-2 text-sm" />
        <button disabled={pending} className="rounded-md bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
          {pending ? 'Asking...' : 'Try'}
        </button>
      </form>
      {state.live && state.draft && (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <Result title="Live" answer={state.live.answer} />
          <Result title="Draft" answer={state.draft.answer} />
        </div>
      )}
    </div>
  );
}
