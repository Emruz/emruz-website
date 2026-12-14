// Names of the public snapshots (#179), apart from public-data.ts so writers can drop them
// without importing what they read.
import 'server-only';
import { dropSnapshot } from './snapshot';

export const SALES = 'sales';
export const OFFERS = 'offers';
export const INSIGHTS = 'insights';
export const UPDATES = 'updates';
export const PUBLIC_SNAPSHOTS = [SALES, OFFERS, INSIGHTS, UPDATES] as const;
export type PublicSnapshot = (typeof PUBLIC_SNAPSHOTS)[number];

/** Drop public snapshots after a change (all of them by default). Never throws. */
export async function dropPublic(...names: PublicSnapshot[]): Promise<void> {
  await Promise.all((names.length ? names : PUBLIC_SNAPSHOTS).map((n) => dropSnapshot(n)));
}
