// Session lifetimes and when a session or its step-up ends (#177). Pure; tests load this file directly.
import 'server-only';

export const SESSION_DAYS = 30;
/** Sliding idle timeout for ordinary sessions. */
export const IDLE_DAYS = 7;
/** Admin sessions: absolute lifetime and idle timeout. */
export const ADMIN_SESSION_HOURS = 12;
export const ADMIN_IDLE_MINUTES = 120;
/** Step-up: admin actions and view-as need a sign-in within this window. */
export const STEP_UP_MINUTES = 60;

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/**
 * When the server stops accepting this session if nothing more happens: the earliest of its
 * expiry, the sliding idle limit and, for an admin, the admin lifetime and admin idle limit.
 * `lastSeenAt` is the time after this request's touch.
 */
export function sessionEnd(s: { expiresAt: number; createdAt: number; lastSeenAt: number }, admin: boolean): number {
  const ends = [s.expiresAt, s.lastSeenAt + IDLE_DAYS * DAY];
  if (admin) ends.push(s.createdAt + ADMIN_SESSION_HOURS * HOUR, s.lastSeenAt + ADMIN_IDLE_MINUTES * MIN);
  return Math.min(...ends);
}

/** When step-up lapses for a session last signed in at `authenticatedAt`. */
export const stepUpEnd = (authenticatedAt: number) => authenticatedAt + STEP_UP_MINUTES * MIN;
