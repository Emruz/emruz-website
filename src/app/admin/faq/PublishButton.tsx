'use client';

import { useActionState } from 'react';
import { publishVersion, type PublishState } from './actions';

/** Publish version, with the result shown next to it (#99). */
export default function PublishButton({ disabled }: { disabled: boolean }) {
  const [state, action, pending] = useActionState<PublishState, FormData>(() => publishVersion(), null);
  return (
    <form action={action} className="contents">
      <button disabled={disabled || pending} className="px-3 py-2 rounded-lg text-sm font-semibold bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-50">
        {pending ? 'Publishing...' : 'Publish version'}
      </button>
      {state && (
        <p
          role={state.ok ? 'status' : 'alert'}
          className={`basis-full rounded-lg border p-3 text-sm ${state.ok ? 'border-success-line bg-success-surface text-success-strong' : 'border-danger-line bg-danger-surface text-danger-strong'}`}
        >
          {state.msg}
        </p>
      )}
    </form>
  );
}
