'use client';

import './globals.css';

/** Last resort when the root layout itself fails (#116): its own page, same next steps. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body className="bg-page text-heading antialiased">
        <title>Something went wrong | Emruz</title>
        <main className="mx-auto max-w-2xl px-4 py-16">
          <p className="text-sm font-semibold uppercase tracking-wide text-primary">Emruz</p>
          <h1 className="mt-2 text-3xl font-bold text-heading">This page didn&apos;t load</h1>
          <p className="mt-3 text-lg text-body">Something went wrong on our side. Try again; if it keeps happening, email support@emruz.com.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={() => retry()} className="inline-flex min-h-11 items-center rounded-lg bg-primary px-5 font-semibold text-on-primary">
              Try again
            </button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- the root layout failed, so a full page load is the safe way home */}
            <a href="/" className="inline-flex min-h-11 items-center rounded-lg border border-input px-5 font-semibold text-heading">Go to the home page</a>
            <a href="/contact" className="inline-flex min-h-11 items-center rounded-lg border border-input px-5 font-semibold text-heading">Contact us</a>
          </div>
        </main>
      </body>
    </html>
  );
}
