// SessionGuard's timers (#177): when the "sign in again" banner is due and when an idle tab signs
// out, worked out from one /api/me answer with no polling. Pure; tests load this file directly.

export type Me = {
  account: unknown;
  isAdmin?: boolean;
  stepUp?: boolean;
  /** When the server stops accepting the session if nothing more happens (ISO) */
  expiresAt?: string;
  /** When step-up lapses (ISO) */
  stepUpAt?: string;
  /** Idle sign-out period from /admin/settings */
  idleMinutes?: number;
};

/** localStorage key holding the last input in any tab, so a busy tab keeps the others signed in. */
export const ACTIVITY_KEY = 'emruz-activity';
/** Write the shared activity time at most this often. */
export const ACTIVITY_WRITE_MS = 5_000;
/** A tab coming back into focus asks /api/me at most this often. */
export const FOCUS_CHECK_MS = 60_000;
/** Longest setTimeout delay; a longer one fires at once. */
export const MAX_DELAY = 2 ** 31 - 1;

export const guarded = (path: string) => path.startsWith('/admin') || path.startsWith('/workbench') || path.startsWith('/partner');
/** Pages whose actions need a recent sign-in, not just a session. */
export const stepUpPath = (path: string) => path.startsWith('/admin') || path.startsWith('/workbench/staff');

const time = (iso: unknown) => {
  const t = typeof iso === 'string' ? Date.parse(iso) : NaN;
  return Number.isFinite(t) ? t : null;
};

/** The banner shows now: signed out, or an admin past step-up on a page that needs it. */
export function lapsed(m: Me | null, path: string, now = Date.now()): boolean {
  if (!m) return false;
  if (!m.account) return true;
  const end = dueAt(m, path);
  return (!!m.isAdmin && !!m.stepUp && stepUpPath(path)) || (end !== null && now >= end);
}

/** When the banner becomes due without another request: the session end, or step-up lapsing on a page that needs it. */
export function dueAt(m: Me | null, path: string): number | null {
  if (!m?.account) return null;
  const ends = [time(m.expiresAt)];
  if (m.isAdmin && stepUpPath(path)) ends.push(time(m.stepUpAt));
  const known = ends.filter((t): t is number => t !== null);
  return known.length ? Math.min(...known) : null;
}

/** setTimeout delay to reach `at`, never negative and never past MAX_DELAY (the callback re-checks). */
export const delayUntil = (at: number, now = Date.now()) => Math.min(MAX_DELAY, Math.max(0, at - now));

/** Idle sign-out period in ms for a signed-in answer, or null when there is none. */
export function idleMs(m: Me | null): number | null {
  const n = m?.account ? Number(m.idleMinutes) : NaN;
  return Number.isFinite(n) && n > 0 ? n * 60_000 : null;
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Last activity seen in any tab, 0 when unknown. */
export function sharedActivity(store: Store | null): number {
  try {
    const t = Number(store?.getItem(ACTIVITY_KEY));
    return Number.isFinite(t) && t > 0 ? t : 0;
  } catch {
    return 0;
  }
}

/** Record activity for every tab; skips the write when one was made in the last few seconds. Returns true if written. */
export function shareActivity(store: Store | null, now = Date.now()): boolean {
  if (!store || now - sharedActivity(store) < ACTIVITY_WRITE_MS) return false;
  try {
    store.setItem(ACTIVITY_KEY, String(now));
    return true;
  } catch {
    return false;
  }
}

/** When an idle tab signs out: the idle period after the latest activity in this tab or any other. */
export const idleDeadline = (ownActivity: number, store: Store | null, idle: number) => Math.max(ownActivity, sharedActivity(store)) + idle;

/** Whether a focus may ask /api/me again (throttled). */
export const focusCheckDue = (lastCheck: number, now = Date.now()) => now - lastCheck >= FOCUS_CHECK_MS;

/** Refresh the server session after input when its end is this close (#177). */
export const TOUCH_BEFORE_MS = 15 * 60_000;
/** At most one refresh this often, even if one fails. */
export const TOUCH_GAP_MS = 60_000;

/**
 * Whether input now should refresh the server session: signed in, the end is known, close and not
 * yet passed, the last refresh was over a minute ago, and refreshing still moves the end (an
 * absolute limit such as the admin 12 hours can't be moved, so `stuck` stops further tries).
 */
export function touchDue(m: Me | null, lastTouch: number, stuck: boolean, now = Date.now()): boolean {
  if (!m?.account || stuck) return false;
  const end = time(m.expiresAt);
  return end !== null && now < end && end - now <= TOUCH_BEFORE_MS && now - lastTouch >= TOUCH_GAP_MS;
}

// ---------- Unsaved changes (security review of Ship B) ----------

/** Unsaved form changes kept in localStorage, tagged with whose they are. */
export type Draft = { at: number; who: string | null; values: Record<string, string | boolean> };
/** How long unsaved changes are kept. */
export const DRAFT_TTL_MS = 24 * 3600_000;

/** The signed-in account's email from an /api/me answer, or null when signed out or unknown. */
export function accountEmail(m: Me | null): string | null {
  const a = m?.account as { email?: unknown } | null | undefined;
  return a && typeof a.email === 'string' && a.email ? a.email.toLowerCase() : null;
}

/**
 * A tag for an account, so a draft names its owner without storing the email.
 * Not secret: it only keeps one account's drafts from being shown to another.
 */
export async function ownerTag(email: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`emruz-draft:${email.toLowerCase()}`)));
  return Array.from(bytes.slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * What to do with a saved draft for the signed-in owner: put it back only when it is fresh and the
 * same account saved it. Another account's draft, an untagged one or an expired one is dropped.
 * With no owner known (signed out, or /api/me failed) it is kept for later.
 */
export function draftFate(d: Partial<Draft> | null, owner: string | null, now = Date.now()): 'restore' | 'drop' | 'keep' {
  if (!d) return 'keep';
  if (typeof d.at !== 'number' || now - d.at >= DRAFT_TTL_MS) return 'drop';
  if (!owner) return 'keep';
  return d.who === owner ? 'restore' : 'drop';
}
