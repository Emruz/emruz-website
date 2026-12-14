import 'server-only';
import fs from 'node:fs/promises';
import path from 'node:path';
import { parseLaunches, withLaunch, type ActiveLaunch } from './tick-core';

// The active launches flag (#179): Netlify Blobs in production, a local file in development.
// Kept outside Postgres so the launch job can see there's nothing to do without waking the database.

const KEY = 'active';
const LOCAL = path.join(process.cwd(), '.data', 'launch-active.json');
const isNetlify = () => !!(process.env.NETLIFY || process.env.NETLIFY_BLOBS_CONTEXT);

async function store() {
  const { getStore } = await import('@netlify/blobs');
  return getStore({ name: 'launch', consistency: 'strong' });
}

/**
 * The launches the job has work for. A missing flag means none (no launch has closed since #179
 * shipped). Null when the flag can't be read or is damaged, so the job checks the database.
 */
export async function readLaunchFlag(): Promise<ActiveLaunch[] | null> {
  try {
    let raw: unknown;
    if (isNetlify()) raw = await (await store()).get(KEY, { type: 'json' });
    else raw = JSON.parse(await fs.readFile(LOCAL, 'utf8').catch(() => 'null'));
    if (raw === null || raw === undefined) return [];
    return parseLaunches(raw);
  } catch (e) {
    console.error('launch flag read failed', e);
    return null;
  }
}

export async function writeLaunchFlag(launches: ActiveLaunch[]): Promise<void> {
  if (isNetlify()) return void (await (await store()).setJSON(KEY, launches));
  await fs.mkdir(path.dirname(LOCAL), { recursive: true });
  await fs.writeFile(LOCAL, JSON.stringify(launches));
}

/** An offer closed: the job starts checking it at its charge time. A failure is logged; the daily check adds it. */
export async function markLaunch(product: string, chargeAt: Date): Promise<void> {
  try {
    await writeLaunchFlag(withLaunch((await readLaunchFlag()) ?? [], { product, from: chargeAt.toISOString() }));
  } catch (e) {
    console.error(`launch flag for ${product} not saved; the daily check adds it`, e);
  }
}
