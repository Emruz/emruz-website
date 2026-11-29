import type { ReactNode } from 'react';

export const input = 'px-3 py-2 border border-input rounded-lg text-sm';
export const btn = 'px-3 py-2 rounded-lg text-sm font-semibold border border-input hover:bg-surface';
export const danger = 'px-3 py-2 rounded-lg text-sm font-semibold border border-danger-line text-danger-strong hover:bg-danger-surface';

/** Shown when the admin must sign in again before making changes. The page is read-only until then. */
export function ReauthBanner({ next }: { next: string }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning-line bg-warning-surface p-4 text-sm text-warning-strong">
      <span>For security, this page is read-only until you sign in again.</span>
      <a href={`/signin?reauth=1&next=${encodeURIComponent(next)}`} className="font-semibold underline">Sign in again</a>
    </div>
  );
}

/** One-line result of an action: green for success, red for an error. */
export function Notice({ msg, error = false }: { msg?: string; error?: boolean }) {
  if (!msg) return null;
  const tone = error
    ? 'bg-danger-surface border-danger-line text-danger-strong'
    : 'bg-success-surface border-success-line text-success-strong';
  return <p role={error ? 'alert' : 'status'} className={`mb-6 p-3 rounded-lg border text-sm ${tone}`}>{msg}</p>;
}

const tones = {
  good: 'bg-success-surface text-success-strong',
  warn: 'bg-warning-surface text-warning-strong',
  bad: 'bg-danger-surface text-danger-strong',
  muted: 'bg-surface-strong text-body',
  info: 'bg-surface-tint text-primary-hover',
} as const;

export function StatusPill({ tone, children }: { tone: keyof typeof tones; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
}

/** Tone for a licence's status label. */
export function licenceTone(status: string, usable: boolean): keyof typeof tones {
  if (status === 'revoked') return 'bad';
  if (!usable || status === 'past_due') return 'warn';
  return 'good';
}
