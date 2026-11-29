'use client';

import { useActionState } from 'react';
import { joinWaitlistAction, type WaitlistState } from '@/app/waitlist/actions';

const MESSAGES: Record<Exclude<WaitlistState['status'], 'idle'>, string> = {
  check: 'Check your inbox and confirm to join the list.',
  invalid: 'Enter a valid email address.',
  limited: 'Too many tries. Please wait an hour and try again.',
  error: 'Something went wrong. Please try again later.',
};

/** Join a "Coming soon" product's waitlist (#113). Double opt-in: the visitor confirms by email. */
export default function WaitlistForm({ product, productName }: { product: string; productName: string }) {
  const [state, action, pending] = useActionState(joinWaitlistAction, { status: 'idle' } as WaitlistState);
  const id = `waitlist-${product}`;
  const done = state.status === 'check';
  return (
    <form action={action} className="mt-4" aria-describedby={`${id}-status`}>
      <input type="hidden" name="product" value={product} />
      <div className="hidden" aria-hidden="true">
        <label>
          Website <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <label htmlFor={`${id}-email`} className="block text-sm font-medium text-heading">
        Email me when {productName} is available
      </label>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <input
          id={`${id}-email`}
          type="email"
          name="email"
          required
          autoComplete="email"
          maxLength={254}
          disabled={done}
          className="min-w-0 flex-1 rounded-lg border border-input bg-page px-3 py-2 text-heading"
        />
        <button
          type="submit"
          disabled={pending || done}
          className="rounded-lg bg-primary px-4 py-2 font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-60"
        >
          {pending ? 'Joining…' : 'Join the list'}
        </button>
      </div>
      <p id={`${id}-status`} role="status" className={`mt-2 text-sm ${state.status === 'check' || state.status === 'idle' ? 'text-body' : 'text-danger-strong'}`}>
        {state.status === 'idle' ? 'One email when it launches. Nothing else.' : MESSAGES[state.status]}
      </p>
    </form>
  );
}
