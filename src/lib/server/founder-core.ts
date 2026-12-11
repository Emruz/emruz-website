// Founder lifetimes (#138): every lifetime is a founder offer with limited places and a last
// day, set per offer on /admin/settings. Pure functions; tests load this file directly.
import 'server-only';

/** The offers that sell a lifetime. suite: the Emruz Suite founder reservation (#140). */
export const FOUNDER_OFFERS = ['motiv', 'brain', 'brain_beta', 'kits', 'suite'] as const;
export type FounderOffer = (typeof FOUNDER_OFFERS)[number];

/** Places and last day of one offer, from site settings. */
export interface FounderTerms {
  places: number;
  /** Last day on sale, YYYY-MM-DD (UTC). */
  until: string;
}

/** Defaults set by the owner on 2026-12-06. */
export const FOUNDER_PLACES = 152;
export const FOUNDER_UNTIL = '2027-12-21';

/** End of the last day: on sale through 23:59:59 UTC. NaN for a malformed day. */
export function founderEnd(until: string | null): number {
  if (!until || !/^\d{4}-\d{2}-\d{2}$/.test(until)) return NaN;
  return Date.parse(`${until}T23:59:59.999Z`);
}

/** Whether the day has passed. A missing or malformed day counts as passed. */
export function founderExpired(until: string | null, now: number): boolean {
  const end = founderEnd(until);
  return !Number.isFinite(end) || now > end;
}

export const founderLeft = (places: number, sold: number) => Math.max(0, places - sold);

/** On sale until `sold` reaches `places` or the last day passes, whichever comes first. */
export function founderOpen(t: FounderTerms | { places: number; until: string | null }, sold: number, now: number): boolean {
  return !founderExpired(t.until, now) && sold < t.places;
}

/** "21 December 2027". */
export function founderDay(until: string): string {
  return new Date(`${until}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** How many years of the yearly plan the lifetime costs, to one decimal: 299 / 99 is "3", 699 / 249 is "2.8". */
export function yearsOfYearly(lifetime: number, yearly: number): string {
  if (!(lifetime > 0) || !(yearly > 0)) return '';
  return String(Math.round((lifetime / yearly) * 10) / 10);
}

/** Line shown wherever a lifetime is sold. */
export function founderLine(t: FounderTerms, sold: number): string {
  return `Founder offer: ${founderLeft(t.places, sold)} of ${t.places} places left, until ${founderDay(t.until)}.`;
}
