'use client';

import { useActionState, useState } from 'react';
import { joinWaitlistAction, type WaitlistState } from '@/app/waitlist/actions';
import { AI_TOOLS, consentText } from '@/lib/launch-shared';

const MESSAGES: Record<Exclude<WaitlistState['status'], 'idle'>, string> = {
  check: 'Check your inbox and confirm to join the list.',
  invalid: 'Enter a valid email address and tick the box to agree.',
  limited: 'Too many tries. Please wait an hour and try again.',
  error: 'Something went wrong. Try again in a minute, or use the contact page if it keeps happening.',
};

interface Props {
  product: string;
  productName: string;
  /** The page this form is on, recorded with the sign-up (for example "/motiv/brain"). */
  source: string;
  /** Ask which AI tools the person uses. */
  askTools?: boolean;
  /** Offer to apply for the command-line beta. */
  offerBeta?: boolean;
  /** Visible label above the email field. */
  label?: string;
}

/** "Get on the waiting list" for any product (#113, #114). Double opt-in: the visitor confirms by email. */
export default function WaitlistForm({ product, productName, source, askTools = false, offerBeta = false, label }: Props) {
  const [state, action, pending] = useActionState(joinWaitlistAction, { status: 'idle' } as WaitlistState);
  const [beta, setBeta] = useState(false);
  const id = `waitlist-${product}-${source.replace(/[^a-z0-9]/g, '')}`;
  const done = state.status === 'check';
  return (
    <form action={action} className="mt-4" aria-describedby={`${id}-status`}>
      <input type="hidden" name="product" value={product} />
      <input type="hidden" name="source" value={source} />
      <div className="hidden" aria-hidden="true">
        <label>
          Website <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <label htmlFor={`${id}-email`} className="block text-sm font-medium text-heading">
        {label ?? `Get on the ${productName} waiting list`}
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

      {askTools && (
        <fieldset className="mt-4" disabled={done}>
          <legend className="text-sm font-medium text-heading">Which AI tools do you use? (optional)</legend>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm text-body">
            {Object.entries(AI_TOOLS).map(([value, text]) => (
              <label key={value} className="inline-flex items-center gap-2">
                <input type="radio" name="ai_tools" value={value} /> {text}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {offerBeta && (
        <div className="mt-4">
          <div className="flex items-start gap-2 text-sm text-body">
            <input id={`${id}-beta`} type="checkbox" name="beta" value="yes" className="mt-1" disabled={done} onChange={(e) => setBeta(e.target.checked)} />
            <label htmlFor={`${id}-beta`}>I&apos;d like to beta test the command-line version before launch.</label>
          </div>
          {beta && (
            <div className="mt-2">
              <label htmlFor={`${id}-use`} className="block text-sm font-medium text-heading">What would you use it for?</label>
              <textarea
                id={`${id}-use`}
                name="beta_use"
                maxLength={500}
                rows={3}
                disabled={done}
                className="mt-1 w-full rounded-lg border border-input bg-page px-3 py-2 text-sm text-heading"
              />
            </div>
          )}
        </div>
      )}

      <div className="mt-4 flex items-start gap-2 text-sm text-body">
        <input id={`${id}-consent`} type="checkbox" name="consent" value="yes" required className="mt-1" disabled={done} />
        <label htmlFor={`${id}-consent`}>{consentText(productName)}</label>
      </div>

      <p id={`${id}-status`} role="status" className={`mt-2 text-sm ${state.status === 'check' || state.status === 'idle' ? 'text-body' : 'text-danger-strong'}`}>
        {state.status === 'idle' ? 'We send a link to confirm. No spam.' : MESSAGES[state.status]}
      </p>
    </form>
  );
}
