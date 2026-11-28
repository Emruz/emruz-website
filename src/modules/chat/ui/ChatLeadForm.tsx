'use client';

import { useId, useMemo, useState } from 'react';
import SaveBar from './SaveBar';
import { chatHeaders, useEmbed } from './embed';

/**
 * Leave your details, or ask for a call, from the Questions chat (#96). Nothing reaches the
 * team until the visitor confirms by the emailed link. Mirrors LEAD_TOPICS and CALL_WINDOWS
 * in ../core.ts, which the server checks.
 */

const TOPICS: [string, string][] = [
  ['sales', 'Services, assessments or a quote'],
  ['motiv', 'Motiv support'],
  ['kits', 'Kits support'],
  ['other', 'Something else'],
];
const WINDOWS: [string, string][] = [
  ['morning', '9:00 to 12:00'],
  ['midday', '12:00 to 15:00'],
  ['afternoon', '15:00 to 18:00'],
];
const MAX_SLOTS = 3;

const field = 'mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-base sm:text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200';
const label = 'block text-sm font-medium text-gray-800';

function localDay(tz: string, plusDays = 0): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + plusDays * 86_400_000));
  } catch {
    return new Date(Date.now() + plusDays * 86_400_000).toISOString().slice(0, 10);
  }
}

export default function ChatLeadForm({
  kind,
  log,
  topic: initialTopic = 'sales',
  onDone,
  onCancel,
  page = null,
  bot = null,
}: {
  kind: 'lead' | 'call';
  log: string | null;
  /** The page and forced bot (#100), so the lead records which bot it came from. */
  page?: string | null;
  bot?: string | null;
  topic?: string;
  onDone: (message: string) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const embed = useEmbed();
  const zones = useMemo(() => {
    try {
      return Intl.supportedValuesOf('timeZone');
    } catch {
      return ['UTC'];
    }
  }, []);
  const [timeZone, setTimeZone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  const [slots, setSlots] = useState([{ day: '', window: 'morning' }]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const today = localDay(timeZone);
  const last = localDay(timeZone, 60);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget);
    const body = {
      kind,
      log,
      ...(page ? { path: page } : {}),
      ...(bot ? { bot } : {}),
      name: f.get('name'),
      email: f.get('email'),
      company: f.get('company'),
      topic: f.get('topic'),
      note: f.get('note'),
      website: f.get('website'),
      ...(kind === 'call' ? { timeZone, slots: slots.filter((s) => s.day) } : {}),
    };
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/chat/lead', { method: 'POST', headers: chatHeaders(embed, { 'content-type': 'application/json' }), body: JSON.stringify(body) });
      const d = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (res.ok && d.ok) {
        onDone('Thanks. Check your email and confirm. We only send your request to our team after you confirm.');
        return;
      }
      setError(d.error || 'Something went wrong. Try again, or use the contact page.');
    } catch {
      setError('Could not reach the site. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} aria-label={kind === 'call' ? 'Request a call' : 'Leave your details'} className="mr-2 space-y-3 rounded-lg border border-gray-200 bg-white p-3">
      <SaveBar label={busy ? 'Sending...' : 'Send'} note="We email you a link to confirm." />
      <p className="font-semibold text-gray-900">{kind === 'call' ? 'Request a call' : 'Leave your details'}</p>
      {error && <p role="alert" className="rounded bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
      <div>
        <label htmlFor={`${id}-name`} className={label}>Name</label>
        <input id={`${id}-name`} name="name" required maxLength={120} autoComplete="name" className={field} />
      </div>
      <div>
        <label htmlFor={`${id}-email`} className={label}>Email</label>
        <input id={`${id}-email`} name="email" type="email" required maxLength={254} autoComplete="email" className={field} />
      </div>
      <div>
        <label htmlFor={`${id}-company`} className={label}>Company <span className="font-normal text-gray-500">(optional)</span></label>
        <input id={`${id}-company`} name="company" maxLength={160} autoComplete="organization" className={field} />
      </div>
      <div>
        <label htmlFor={`${id}-topic`} className={label}>Topic</label>
        <select id={`${id}-topic`} name="topic" defaultValue={initialTopic} className={field}>
          {TOPICS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>
      {kind === 'call' && (
        <fieldset className="space-y-2">
          <legend className={label}>When suits you?</legend>
          <div>
            <label htmlFor={`${id}-tz`} className="block text-xs text-gray-600">Time zone</label>
            <select id={`${id}-tz`} value={timeZone} onChange={(e) => setTimeZone(e.target.value)} className={field}>
              {zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}
            </select>
          </div>
          {slots.map((s, i) => (
            <div key={i} className="flex gap-2">
              <label className="sr-only" htmlFor={`${id}-day-${i}`}>Day {i + 1}</label>
              <input
                id={`${id}-day-${i}`}
                type="date"
                min={today}
                max={last}
                required={i === 0}
                value={s.day}
                onChange={(e) => setSlots((xs) => xs.map((x, j) => (j === i ? { ...x, day: e.target.value } : x)))}
                className={`${field} mt-0 min-w-0 flex-1`}
              />
              <label className="sr-only" htmlFor={`${id}-win-${i}`}>Time {i + 1}</label>
              <select
                id={`${id}-win-${i}`}
                value={s.window}
                onChange={(e) => setSlots((xs) => xs.map((x, j) => (j === i ? { ...x, window: e.target.value } : x)))}
                className={`${field} mt-0 w-auto`}
              >
                {WINDOWS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
          ))}
          {slots.length < MAX_SLOTS && (
            <button type="button" onClick={() => setSlots((xs) => [...xs, { day: '', window: 'morning' }])} className="text-sm text-blue-700 underline">
              Add another time
            </button>
          )}
        </fieldset>
      )}
      <div>
        <label htmlFor={`${id}-note`} className={label}>Note <span className="font-normal text-gray-500">(optional)</span></label>
        <textarea id={`${id}-note`} name="note" rows={2} maxLength={1000} className={field} />
      </div>
      {/* Spam trap: hidden from people, filled in by bots */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor={`${id}-website`}>Website</label>
        <input id={`${id}-website`} name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <button type="button" onClick={onCancel} className="text-sm text-gray-600 underline">Cancel</button>
    </form>
  );
}
