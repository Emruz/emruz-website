'use client';

import { useEffect, useRef } from 'react';

/**
 * Bot check for a public form that sends email (#149). Put it inside the form. It adds a hidden
 * website field (bots fill it in) and a hidden bot_check field. On the first focus in the form it
 * fetches a challenge from /api/bot-check and solves it in the background; a submit waits until
 * the answer is ready. The server checks both with passesBotCheck.
 */
const MIN_FILL_MS = 2_100;
const MAX_AGE_MS = 25 * 60_000;

interface Challenge {
  salt: string;
  challenge: string;
  max: number;
  signature: string;
}

async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function solve(): Promise<{ value: string; issued: number }> {
  const res = await fetch('/api/bot-check', { cache: 'no-store' });
  if (!res.ok) throw new Error(`bot check ${res.status}`);
  const c = (await res.json()) as Challenge;
  const issued = Number(/\?t=(\d+)$/.exec(c.salt)?.[1]) || Date.now();
  for (let n = 0; n <= c.max; n++) {
    if ((await sha256Hex(c.salt + n)) === c.challenge) {
      return { value: JSON.stringify({ salt: c.salt, challenge: c.challenge, number: n, signature: c.signature }), issued };
    }
  }
  throw new Error('bot check not solved');
}

export default function BotCheck({ honeypot = true }: { honeypot?: boolean }) {
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const field = input.current;
    const form = field?.form;
    if (!field || !form) return;
    let work: Promise<{ value: string; issued: number }> | null = null;
    let ready: { value: string; issued: number } | null = null;

    const start = () => {
      if (!work || (ready && Date.now() - ready.issued > MAX_AGE_MS)) {
        ready = null;
        field.value = '';
        work = solve().then((r) => {
          ready = r;
          field.value = r.value;
          return r;
        });
        work.catch(() => {
          work = null; // try again on the next focus or submit
        });
      }
      return work;
    };

    const onSubmit = (e: SubmitEvent) => {
      if (ready && Date.now() - ready.issued <= MAX_AGE_MS && Date.now() - ready.issued >= MIN_FILL_MS) {
        // Each answer works once. The form has read it by now, so get a fresh one for a second
        // submit on the same page (a form that shows its result without reloading).
        setTimeout(() => {
          work = null;
          ready = null;
          start();
        }, 0);
        return;
      }
      // Hold this submit, finish the check, then submit again with the same button
      e.preventDefault();
      e.stopImmediatePropagation();
      const submitter = e.submitter;
      start()
        .then((r) => new Promise((ok) => setTimeout(ok, Math.max(0, r.issued + MIN_FILL_MS - Date.now()))))
        .then(() => form.requestSubmit(submitter as HTMLElement | null))
        .catch(() => {
          // Couldn't reach the server; submit anyway and let it decide
          field.value = '';
          form.removeEventListener('submit', onSubmit, true);
          form.requestSubmit(submitter as HTMLElement | null);
        });
    };

    form.addEventListener('focusin', start, { once: true });
    form.addEventListener('submit', onSubmit, true);
    return () => {
      form.removeEventListener('focusin', start);
      form.removeEventListener('submit', onSubmit, true);
    };
  }, []);

  return (
    <>
      {honeypot && (
        <div className="hidden" aria-hidden="true">
          <label>
            Website <input type="text" name="website" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
      )}
      <input ref={input} type="hidden" name="bot_check" defaultValue="" />
    </>
  );
}
