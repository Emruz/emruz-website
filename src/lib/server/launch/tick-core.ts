// When the launch job needs the database (#179). Pure; tests load this file directly.
// Netlify Database sleeps after a few idle minutes, and the job runs every 15 minutes, so it reads a
// flag kept in Netlify Blobs first and only queries Postgres when a launch has work due.

import { betaWindowEnd } from './core';

/** A closed offer the job still has work for, from `from` on (its charge time). */
export type ActiveLaunch = { product: string; from: string };

/** Once a day the job checks the database anyway, so a flag that failed to save is put right. */
export const DAILY_CHECK_UTC_HOUR = 0;

/**
 * Whether this run should query the database: the flag couldn't be read (null), a launch's charge
 * time has come, or it is the daily check (the first run after midnight UTC).
 */
export function tickDue(flag: ActiveLaunch[] | null, now: number, everyMinutes = 15): boolean {
  if (flag === null) return true;
  const d = new Date(now);
  if (d.getUTCHours() === DAILY_CHECK_UTC_HOUR && d.getUTCMinutes() < everyMinutes) return true;
  return flag.some((l) => Date.parse(l.from) <= now);
}

/** A closed, not cancelled offer and what is still waiting on it. */
export interface LaunchState {
  product: string;
  charge_at: Date | string | null;
  beta_cents: number | null;
  beta_window_days: number;
  /** Reservations to charge, being charged, or with an invoice to pay or release */
  waiting: boolean;
  /** Paid reservations with no licence or subscription yet */
  unlicensed: boolean;
}

/**
 * The launches the job still has work for: before the charge time (closing), and after it until
 * every reservation is settled, every paid one has its licence and the beta tester window is over.
 */
export function activeLaunches(rows: LaunchState[], now: number): ActiveLaunch[] {
  const out: ActiveLaunch[] = [];
  for (const r of rows) {
    if (!r.charge_at) continue;
    const charge = new Date(r.charge_at);
    const betaOpen = !!r.beta_cents && now < betaWindowEnd(charge, r.beta_window_days).getTime();
    if (now < charge.getTime() || r.waiting || r.unlicensed || betaOpen) out.push({ product: r.product, from: charge.toISOString() });
  }
  return out.sort((a, b) => a.product.localeCompare(b.product));
}

/** Add or replace one launch in the flag. */
export const withLaunch = (flag: ActiveLaunch[], l: ActiveLaunch): ActiveLaunch[] =>
  [...flag.filter((x) => x.product !== l.product), l].sort((a, b) => a.product.localeCompare(b.product));

export const sameLaunches = (a: ActiveLaunch[] | null, b: ActiveLaunch[]) => JSON.stringify(a) === JSON.stringify(b);

/** A flag read from storage, or null when it isn't a list of launches. */
export function parseLaunches(v: unknown): ActiveLaunch[] | null {
  if (!Array.isArray(v)) return null;
  const ok = v.every((x) => x && typeof x.product === 'string' && typeof x.from === 'string' && Number.isFinite(Date.parse(x.from)));
  return ok ? (v as ActiveLaunch[]) : null;
}
