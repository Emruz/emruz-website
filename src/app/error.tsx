'use client';

import { useEffect } from 'react';
import ErrorScreen from '@/components/ErrorScreen';

/** Branded page for an error thrown while rendering a page (#116). The digest matches the server log. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error && 'digest' in error && typeof error.digest === 'string' ? error.digest : null;
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <ErrorScreen
      code="Error"
      title="This page didn't load"
      message={`Something went wrong on our side. Try again; if it keeps happening, contact us${digest ? ` and mention reference ${digest}` : ''}.`}
    >
      <button
        type="button"
        onClick={() => retry()}
        className="inline-flex min-h-11 items-center rounded-lg border border-primary px-5 font-semibold text-primary hover:bg-surface-tint transition-colors"
      >
        Try again
      </button>
    </ErrorScreen>
  );
}
