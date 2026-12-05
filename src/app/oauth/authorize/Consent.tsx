'use client';

import { useState } from 'react';

const btn = 'px-4 py-2 rounded-lg text-sm font-semibold';

export default function Consent({
  params,
  appName,
  returnHost,
  email,
  scopes = ['kits:read'],
}: {
  params: Record<string, string | undefined>;
  appName: string;
  returnHost: string;
  email: string;
  scopes?: string[];
}) {
  const kits = scopes.includes('kits:read');
  const support = scopes.includes('support:ask');
  const [busy, setBusy] = useState<'approve' | 'deny' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(decision: 'approve' | 'deny') {
    setBusy(decision);
    setError(null);
    try {
      const res = await fetch('/api/oauth/consent', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...params, decision }),
      });
      const body = (await res.json()) as { redirect?: string; error?: string };
      if (body.redirect) {
        window.location.assign(body.redirect);
        return;
      }
      setError(body.error || 'Something went wrong. Try again, or close this window and connect again from your app.');
    } catch {
      setError('Could not reach emruz.com. Check your connection and try again.');
    }
    setBusy(null);
  }

  return (
    <div className="max-w-xl rounded-lg border border-line bg-page p-6 space-y-5">
      <div>
        <p className="text-sm text-body">Signed in as {email}</p>
        <h2 className="mt-1 text-xl font-bold text-heading break-words">
          {kits && support ? `${appName} wants to read your Emruz kits and send support questions` : support ? `${appName} wants to send support questions to Emruz` : `${appName} wants to read your Emruz kits`}
        </h2>
      </div>
      <ul className="list-disc pl-5 space-y-1 text-sm text-body">
        {kits && <li>It can list the kit skills and read the ones your account has.</li>}
        {support && <li>It can send Emruz a support question as you, only after you see and approve exactly what is sent.</li>}
        <li>It cannot change anything else or see your profile, billing or other data.</li>
        <li>You can disconnect it any time on your account page.</li>
      </ul>
      {kits && (
        <p className="text-sm text-body">
          How sign-in, tokens and your data are handled:{' '}
          <a href="/kits/security" target="_blank" rel="noopener" className="font-semibold text-primary underline">kits security and data statement</a>.
        </p>
      )}
      <p className="text-sm text-body break-words">
        After you approve, you go back to <span className="font-semibold text-heading">{returnHost}</span>. The app name comes from the app itself; only approve if you just started connecting it.
      </p>
      {error && (
        <p role="alert" className="p-3 rounded-lg border border-danger-line bg-danger-surface text-sm text-danger-strong">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={!!busy} onClick={() => decide('approve')} className={`${btn} bg-primary-hover text-on-primary hover:bg-primary-hover disabled:opacity-60`}>
          {busy === 'approve' ? 'Connecting…' : 'Approve'}
        </button>
        <button type="button" disabled={!!busy} onClick={() => decide('deny')} className={`${btn} border border-input hover:bg-surface disabled:opacity-60`}>
          Deny
        </button>
      </div>
    </div>
  );
}
