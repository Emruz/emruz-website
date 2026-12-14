'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import {
  accountEmail, delayUntil, draftFate, dueAt, focusCheckDue, guarded, idleDeadline, idleMs, lapsed, ownerTag, shareActivity, touchDue,
  type Draft, type Me,
} from '@/lib/session-timers';

/*
 * Admin, workbench and partner pages ask for a fresh sign-in before sensitive changes.
 * This keeps whatever is typed into forms on those pages, checks the sign-in
 * before a form is submitted, and if it has lapsed sends the user to sign in
 * and puts their changes back when they return. It also warns ahead of time.
 *
 * No polling (#177): /api/me is asked on page load, on submit and on tab focus (at
 * most once a minute). Its answer says when the session and step-up end, and a timer
 * shows the banner then. A tab with no input in any tab for the idle period set on
 * /admin/settings signs out on the server and goes to sign-in. While someone is working,
 * input close to the server's idle limit sends one /api/session/touch to keep it alive.
 * Drafts are tagged with the account that typed them and put back only for that account, so an
 * idle sign-out never shows one person's unsaved changes to the next person on the browser.
 */

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
const PASS = 'guardPass';


const fieldsOf = (form: HTMLFormElement) =>
  Array.from(form.elements).filter(
    (el): el is Field =>
      (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) &&
      !!el.name &&
      !['hidden', 'submit', 'button', 'file', 'password'].includes(el.type),
  );

const isGet = (f: HTMLFormElement) => f.getAttribute('method')?.toLowerCase() === 'get';
const formsOf = () => Array.from(document.querySelectorAll('form')).filter((f) => !isGet(f));

const keyFor = (form: HTMLFormElement) => {
  const i = Array.from(document.querySelectorAll('form')).indexOf(form);
  return `emruz-draft:${location.pathname}${location.search}:${form.id || i}`;
};

/** Who is signed in on this page (a tag, not the email), once /api/me has answered. */
let owner: string | null = null;

function read(key: string): Partial<Draft> | null {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null') as Partial<Draft> | null;
  } catch {
    return null;
  }
}
function clear(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {}
}
function save(form: HTMLFormElement) {
  const values: Draft['values'] = {};
  for (const el of fieldsOf(form)) {
    if (el instanceof HTMLInputElement && el.type === 'checkbox') values[el.name] = el.checked;
    else if (el instanceof HTMLInputElement && el.type === 'radio') {
      if (el.checked) values[el.name] = el.value;
    } else values[el.name] = el.value;
  }
  try {
    localStorage.setItem(keyFor(form), JSON.stringify({ at: Date.now(), who: owner, values } satisfies Draft));
  } catch {}
}

/** Set a value so React-controlled fields notice it too. */
function setField(el: Field, v: string | boolean) {
  if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) {
    const want = el.type === 'checkbox' ? v === true : v === el.value;
    if (el.checked !== want) el.click();
    return;
  }
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')?.set?.call(el, String(v));
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
}

function restore(): string[] {
  const keys: string[] = [];
  for (const form of formsOf()) {
    const key = keyFor(form);
    const d = read(key);
    const fate = draftFate(d, owner);
    if (fate === 'drop') clear(key);
    const values = fate === 'restore' ? d?.values : undefined;
    if (!values) continue;
    let changed = false;
    for (const el of fieldsOf(form)) {
      if (!(el.name in values)) continue;
      const v = values[el.name];
      if (el instanceof HTMLInputElement && el.type === 'radio') {
        if (v === el.value && !el.checked) {
          setField(el, v);
          changed = true;
        }
        continue;
      }
      const now = el instanceof HTMLInputElement && el.type === 'checkbox' ? el.checked : el.value;
      if (now !== v) {
        setField(el, v);
        changed = true;
      }
    }
    if (changed) keys.push(key);
    else clear(key);
  }
  return keys;
}

/** When this page last asked /api/me, for the focus throttle. */
let lastCheck = 0;
/** The answer being fetched, shared by callers within a second (page load asks from two places). */
let inFlight: Promise<Me | null> | null = null;

async function ask(): Promise<Me | null> {
  let m: Me | null = null;
  try {
    const r = await fetch('/api/me', { cache: 'no-store' });
    m = (await r.json()) as Me;
  } catch {
    return null;
  }
  // Keep the last known owner when the answer says signed out: what is typed after the session
  // ended still belongs to that account and comes back when it signs in again (review rev-1)
  const email = accountEmail(m);
  if (email) {
    try {
      owner = await ownerTag(email);
    } catch {
      /* keep the last known owner */
    }
  }
  return m;
}

function me(): Promise<Me | null> {
  if (inFlight && Date.now() - lastCheck < 1_000) return inFlight;
  lastCheck = Date.now();
  inFlight = ask();
  return inFlight;
}

const store = () => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};
const signInUrl = () => `/signin?reauth=1&next=${encodeURIComponent(location.pathname + location.search)}`;

export default function SessionGuard() {
  const path = usePathname();
  const [restored, setRestored] = useState<string[]>([]);
  const [due, setDue] = useState(false);
  const on = guarded(path);

  // Bring back unsaved changes after a sign-in
  useEffect(() => {
    if (!on) return;
    // Wait for who is signed in, so only their own drafts come back
    let stop = false;
    const t = setTimeout(() => {
      void me().then(() => {
        if (!stop) setRestored(restore());
      });
    }, 50);
    return () => {
      stop = true;
      clearTimeout(t);
    };
  }, [on, path]);

  // Keep drafts and check the sign-in before submitting
  useEffect(() => {
    if (!on) return;
    const draft = (e: Event) => {
      const form = (e.target as Element | null)?.closest?.('form');
      if (form && !isGet(form)) save(form);
    };
    const submit = async (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement;
      if (!(form instanceof HTMLFormElement) || isGet(form)) return;
      if (form.dataset[PASS]) {
        delete form.dataset[PASS];
        clear(keyFor(form));
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      const submitter = e.submitter as HTMLButtonElement | null;
      if (fieldsOf(form).length) save(form);
      const m = await me();
      if (lapsed(m, location.pathname)) {
        location.href = signInUrl();
        return;
      }
      form.dataset[PASS] = '1';
      form.requestSubmit(submitter && submitter.form === form ? submitter : undefined);
    };
    document.addEventListener('input', draft, true);
    document.addEventListener('change', draft, true);
    window.addEventListener('submit', submit, true);
    return () => {
      document.removeEventListener('input', draft, true);
      document.removeEventListener('change', draft, true);
      window.removeEventListener('submit', submit, true);
    };
  }, [on]);

  // Warn when the session or step-up ends, and sign out an idle tab. Timers only, no polling.
  useEffect(() => {
    if (!on) return;
    let stop = false;
    let signingOut = false;
    let answer: Me | null = null;
    let own = Date.now();
    let dueTimer: ReturnType<typeof setTimeout> | undefined;
    let idleTimer: ReturnType<typeof setTimeout> | undefined;
    let lastTouch = 0;
    let stuck = false;

    const signOut = async () => {
      if (signingOut) return;
      signingOut = true;
      for (const form of formsOf()) if (fieldsOf(form).length) save(form);
      try {
        await fetch('/auth/signout', { method: 'POST', redirect: 'manual', cache: 'no-store' });
      } catch {}
      location.href = signInUrl();
    };
    const armDue = () => {
      clearTimeout(dueTimer);
      const at = dueAt(answer, location.pathname);
      if (at === null) return;
      dueTimer = setTimeout(() => (Date.now() >= at ? setDue(true) : armDue()), delayUntil(at));
    };
    const armIdle = () => {
      clearTimeout(idleTimer);
      const idle = idleMs(answer);
      if (idle === null || stop) return;
      const at = idleDeadline(own, store(), idle);
      if (Date.now() >= at) {
        void signOut();
        return;
      }
      idleTimer = setTimeout(armIdle, delayUntil(at));
    };
    const check = async () => {
      const m = await me();
      if (stop) return;
      answer = m;
      stuck = false;
      setDue(lapsed(m, location.pathname));
      armDue();
      armIdle();
    };
    const touch = async () => {
      const before = answer?.expiresAt;
      lastTouch = Date.now();
      try {
        const r = await fetch('/api/session/touch', { method: 'POST', cache: 'no-store' });
        const t = (await r.json()) as { account: unknown; expiresAt?: string };
        if (stop || !answer || !r.ok) return;
        if (!t.account) {
          answer = { account: null };
          setDue(true);
          return;
        }
        // An end that didn't move is an absolute limit: stop trying
        stuck = !t.expiresAt || !before || Date.parse(t.expiresAt) <= Date.parse(before);
        answer = { ...answer, expiresAt: t.expiresAt };
        armDue();
      } catch {}
    };
    const active = () => {
      own = Date.now();
      shareActivity(store(), own);
      if (!signingOut && touchDue(answer, lastTouch, stuck, own)) void touch();
    };
    const back = () => {
      if (document.visibilityState !== 'visible') return;
      armIdle();
      if (!signingOut && focusCheckDue(lastCheck)) void check();
    };

    active();
    void check();
    const events = ['pointerdown', 'keydown', 'input', 'wheel', 'scroll', 'touchstart'] as const;
    for (const e of events) window.addEventListener(e, active, { capture: true, passive: true });
    document.addEventListener('visibilitychange', back);
    window.addEventListener('focus', back);
    return () => {
      stop = true;
      clearTimeout(dueTimer);
      clearTimeout(idleTimer);
      for (const e of events) window.removeEventListener(e, active, { capture: true });
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('focus', back);
    };
  }, [on, path]);

  if (!on || (!due && !restored.length)) return null;
  return (
    <div className="fixed bottom-4 inset-x-4 z-50 flex flex-col items-center gap-2 pointer-events-none">
      {restored.length > 0 && (
        <div role="status" className="pointer-events-auto max-w-lg w-full flex items-center justify-between gap-3 p-3 rounded-lg shadow-lg bg-surface-tint border border-primary-soft text-sm text-primary-hover">
          <span>Your unsaved changes are back. Review and save.</span>
          <button
            type="button"
            className="font-semibold underline shrink-0"
            onClick={() => {
              restored.forEach(clear);
              location.reload();
            }}
          >
            Discard
          </button>
        </div>
      )}
      {due && (
        <div role="status" className="pointer-events-auto max-w-lg w-full flex items-center justify-between gap-3 p-3 rounded-lg shadow-lg bg-warning-surface border border-warning-line text-sm text-warning-strong">
          <span>For your security, sign in again before making changes. Anything you type now is kept.</span>
          <a href={signInUrl()} className="font-semibold underline shrink-0">Sign in</a>
        </div>
      )}
    </div>
  );
}
