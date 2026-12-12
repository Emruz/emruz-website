import 'server-only';
import { db } from '../db';
import { dropPublic, OFFERS } from '../public-names';
import { readLaunchFlag, writeLaunchFlag } from './flag';
import { runLaunchTick } from './offer';
import { activeLaunches, sameLaunches, tickDue, type ActiveLaunch, type LaunchState } from './tick-core';

/** What is still waiting on each closed, not cancelled offer: one query. */
export async function launchStates(): Promise<LaunchState[]> {
  return db()<LaunchState[]>`
    select p.product, p.charge_at, p.beta_cents, p.beta_window_days,
      exists(select 1 from reservations r where r.product = p.product
        and (r.status in ('reserved', 'charging') or (r.status = 'payment_due' and r.invoice_url is not null))) as waiting,
      exists(select 1 from reservations r where r.product = p.product and r.status = 'paid'
        and not exists (select 1 from product_licences l where l.reservation_id = r.id)
        and not exists (select 1 from subscriptions s where s.reservation_id = r.id)) as unlicensed
    from product_offers p where p.closed_at is not null and p.cancelled_at is null`;
}

export interface TickDeps {
  read: () => Promise<ActiveLaunch[] | null>;
  write: (l: ActiveLaunch[]) => Promise<void>;
  run: (now: number) => Promise<Record<string, number>>;
  states: () => Promise<LaunchState[]>;
  /** Places changed: refresh what product pages show (#179). */
  placesChanged: () => Promise<void>;
}

const DEPS: TickDeps = { read: readLaunchFlag, write: writeLaunchFlag, run: runLaunchTick, states: launchStates, placesChanged: () => dropPublic(OFFERS) };

/**
 * The scheduled launch job (#179): with no launch due it returns without touching the database, so
 * the database can sleep. When it runs, it sets the flag again from the database.
 */
export async function scheduledLaunchTick(now = Date.now(), deps: TickDeps = DEPS) {
  const flag = await deps.read();
  if (!tickDue(flag, now)) return { skipped: true, active: flag?.length ?? 0 };
  const out = await deps.run(now);
  if ((out.charged ?? 0) + (out.failed ?? 0) + (out.released ?? 0) + (out.licences ?? 0) > 0) await deps.placesChanged();
  const active = activeLaunches(await deps.states(), now);
  if (!sameLaunches(flag, active)) {
    await deps.write(active).catch((e) => console.error('launch flag write failed', e));
  }
  return { ...out, skipped: false, active: active.length };
}
