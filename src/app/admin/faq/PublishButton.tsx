'use client';

import { useActionState } from 'react';
import { publishVersion, type PublishState } from './actions';

/** Publish version, with the result shown next to it (#99). */
export default function PublishButton({ disabled }: { disabled: boolean }) {
  const [state, action, pending] = useActionState<PublishState, FormData>(() => publishVersion(), null);
  return (
    <form action={action} className="contents">
      <button disabled={disabled || pending} className="px-3 py-2 rounded-md text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50">
        {pending ? 'Publishing...' : 'Publish version'}
      </button>
      {state && (
        <p
          role={state.ok ? 'status' : 'alert'}
          className={`basis-full rounded-md border p-3 text-sm ${state.ok ? 'border-green-300 bg-green-50 text-green-900' : 'border-red-300 bg-red-50 text-red-800'}`}
        >
          {state.msg}
        </p>
      )}
    </form>
  );
}
