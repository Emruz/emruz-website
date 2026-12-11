'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * The module's copy of the site's BotCheck (src/components/BotCheck.tsx) for the lead form (#160).
 * It fetches its challenge from the host's /api/bot-check, and the host checks the answer
 * (ChatHost.passesBotCheck). The error names no address, since the form may be on another site.
 *
 * Bot check for a public form that sends email (#149). Put it inside the form. It adds a hidden
 * website field (bots fill it in) and a hidden bot_check field. On the first focus in the form it
 * fetches a challenge from /api/bot-check and solves it in the background; a submit waits until
 * the answer is ready. The server checks both with passesBotCheck.
 *
 * Timing uses this browser's own clock from when the challenge arrived, never the server's time,
 * so a wrong clock can't loop or hang the form. If the check can't be done, the form shows an
 * error and doesn't submit, because the server would answer like a success and send nothing.
 */
const MIN_FILL_MS = 2_100;
const MAX_AGE_MS = 25 * 60_000;

interface Challenge {
  salt: string;
  challenge: string;
  max: number;
  signature: string;
}

interface Ready {
  value: string;
  /** performance.now() when the challenge arrived */
  at: number;
}

async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function solve(): Promise<Ready> {
  const res = await fetch('/api/bot-check', { cache: 'no-store' });
  if (!res.ok) throw new Error(`bot check ${res.status}`);
  const c = (await res.json()) as Challenge;
  const at = performance.now();
  for (let n = 0; n <= c.max; n++) {
    if ((await sha256Hex(c.salt + n)) === c.challenge) {
      return { value: JSON.stringify({ salt: c.salt, challenge: c.challenge, number: n, signature: c.signature }), at };
    }
  }
  throw new Error('bot check not solved');
}

export default function BotCheck({ honeypot = true }: { honeypot?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const field = input.current;
    const form = field?.form;
    if (!field || !form) return;
    let work: Promise<Ready> | null = null;
    let ready: Ready | null = null;
    let waiting = false;

    const start = () => {
      if (!work || (ready && performance.now() - ready.at > MAX_AGE_MS)) {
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
      const age = ready ? performance.now() - ready.at : -1;
      if (!waiting && ready && age >= MIN_FILL_MS && age <= MAX_AGE_MS) {
        // Each answer works once. The form has read it by now, so get a fresh one for a second
        // submit on the same page (a form that shows its result without reloading).
        setTimeout(() => {
          work = null;
          ready = null;
          start();
        }, 0);
        return;
      }
      // Hold this submit, finish the check, then submit again with the same button.
      // A second click while waiting is ignored, so one answer is never sent twice.
      e.preventDefault();
      e.stopImmediatePropagation();
      if (waiting) return;
      waiting = true;
      setFailed(false);
      const submitter = e.submitter;
      start()
        .then((r) => new Promise((ok) => setTimeout(ok, Math.max(0, r.at + MIN_FILL_MS - performance.now()))))
        .then(() => {
          waiting = false;
          form.requestSubmit(submitter as HTMLElement | null);
        })
        .catch(() => {
          waiting = false;
          setFailed(true);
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
      {failed && (
        <p role="alert" className="text-sm text-danger-strong">
          We couldn&apos;t check this form. Wait a minute, then try again, or use the contact page.
        </p>
      )}
    </>
  );
}
