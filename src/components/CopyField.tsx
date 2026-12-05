'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

/** A value to paste somewhere else, with a copy button that says when it worked (#115). */
export default function CopyField({ value, label }: { value: string; label: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copy = () => {
    const done = (s: 'copied' | 'failed') => {
      setState(s);
      setTimeout(() => setState('idle'), 2500);
    };
    if (!navigator.clipboard) return done('failed');
    navigator.clipboard.writeText(value).then(() => done('copied'), () => done('failed'));
  };
  return (
    <div className="mt-2 flex items-stretch gap-2">
      <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded-lg border border-line bg-surface px-3 py-2.5 text-sm text-heading">
        {value}
      </code>
      <button
        type="button"
        onClick={copy}
        aria-label={`Copy ${label}`}
        className="inline-flex min-h-11 flex-shrink-0 items-center gap-1.5 rounded-lg border border-input px-3 text-sm font-semibold text-heading hover:bg-surface transition-colors"
      >
        {state === 'copied' ? <Check className="h-4 w-4 text-success-strong" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
        {state === 'copied' ? 'Copied' : 'Copy'}
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {state === 'copied' ? `${label} copied` : state === 'failed' ? 'Could not copy. Select the text and copy it.' : ''}
      </span>
    </div>
  );
}
