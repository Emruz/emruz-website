'use client';

import { useActionState } from 'react';
import { tryQuestion, type TryState } from './actions';

type Answer = NonNullable<TryState['live']>['answer'];

function Result({ title, answer }: { title: string; answer: Answer }) {
  return (
    <div className="rounded-lg border border-gray-200 p-3 text-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{title}</p>
      {answer.kind === 'faq' && (
        <>
          <p className="mt-1 font-semibold text-gray-900">{answer.question}</p>
          <p className="text-xs text-gray-500 font-mono">{answer.key} · confidence {answer.confidence}</p>
        </>
      )}
      {answer.kind === 'page' && <p className="mt-1">Page <span className="font-mono">{answer.path}</span> · confidence {answer.confidence}</p>}
      {answer.kind === 'none' && <p className="mt-1 text-amber-800">No answer (confidence {answer.confidence})</p>}
    </div>
  );
}

/** Ask the live version and the draft the same question (#98), to check a change before publishing. */
export default function TryBox() {
  const [state, action, pending] = useActionState<TryState, FormData>(tryQuestion, { q: '', live: null, draft: null });
  return (
    <div className="rounded-xl border border-gray-200 p-5">
      <form action={action} className="flex flex-wrap gap-2">
        <label htmlFor="try-q" className="sr-only">Question to try</label>
        <input id="try-q" name="q" defaultValue={state.q} maxLength={300} placeholder="Try a question against the live version and the draft" className="min-w-0 flex-1 px-3 py-2 border border-gray-300 rounded-md text-sm" />
        <button disabled={pending} className="px-3 py-2 rounded-md text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50">
          {pending ? 'Asking...' : 'Try'}
        </button>
      </form>
      {state.live && state.draft && (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <Result title={`Live (${state.live.version ?? 'none published'})`} answer={state.live.answer} />
          <Result title="Draft" answer={state.draft.answer} />
        </div>
      )}
    </div>
  );
}
