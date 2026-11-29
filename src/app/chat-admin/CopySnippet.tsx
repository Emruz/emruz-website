'use client';

import { useState } from 'react';

/** The embed snippet with a copy button (#103). */
export default function CopySnippet({ snippet }: { snippet: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded-md bg-gray-100 px-3 py-2 text-xs text-gray-800">{snippet}</code>
      <button
        type="button"
        onClick={() =>
          navigator.clipboard.writeText(snippet).then(
            () => {
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            },
            () => setCopied(false),
          )
        }
        className="rounded-md border border-gray-300 px-3 py-2 text-xs font-semibold hover:bg-gray-50"
      >
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}
