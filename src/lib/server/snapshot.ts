import 'server-only';

/**
 * Snapshots of what public pages read (#179), kept in Netlify Blobs so a page view doesn't wake
 * Netlify Database. Each server instance keeps a snapshot in memory for MEMORY_MS (the agreed
 * time for a change to show everywhere); a new instance reads Blobs, not Postgres. The database
 * is read only when the snapshot is missing, dropped or older than its maximum age.
 *
 * Every change to what a snapshot holds calls dropSnapshot. The drop replaces the blob, so a
 * read of the database that started before the change can't save its old answer over it
 * (the save is conditional on the blob being unchanged since it was read).
 * Locally (no Netlify) there is no Blobs layer: memory only.
 */

/** How long an instance keeps a snapshot in memory: a change shows everywhere within this. */
export const MEMORY_MS = 60_000;
/** Safety net: a snapshot is read from the database again after this, even with no change. */
export const MAX_AGE_MS = 6 * 3600_000;

type Stored<T> = { v: T; at: number } | { stale: true; at: number };

export interface SnapshotStore {
  get(name: string): Promise<{ data: unknown; etag?: string } | null>;
  /** Save only if the blob is unchanged since `etag` (or still missing when etag is undefined). */
  setIf(name: string, data: unknown, etag: string | undefined): Promise<boolean>;
  set(name: string, data: unknown): Promise<void>;
}

const isNetlify = () => !!(process.env.NETLIFY || process.env.NETLIFY_BLOBS_CONTEXT);

async function blobs(): Promise<SnapshotStore | null> {
  if (!isNetlify()) return null;
  const { getStore } = await import('@netlify/blobs');
  const s = getStore({ name: 'snapshots', consistency: 'strong' });
  return {
    get: async (name) => {
      const r = await s.getWithMetadata(name, { type: 'json' });
      return r ? { data: r.data, etag: r.etag } : null;
    },
    setIf: async (name, data, etag) => (await s.setJSON(name, data, etag ? { onlyIfMatch: etag } : { onlyIfNew: true })).modified,
    set: async (name, data) => void (await s.setJSON(name, data)),
  };
}

let storeFor: () => Promise<SnapshotStore | null> = blobs;
/** Tests: a stand-in for Netlify Blobs (null for memory only). */
export function setSnapshotStore(s: SnapshotStore | null | undefined) {
  storeFor = s === undefined ? blobs : async () => s;
  memory.clear();
}

const memory = new Map<string, { at: number; v: unknown; gen: number }>();
const gens = new Map<string, number>();
const loading = new Map<string, Promise<unknown>>();
const gen = (name: string) => gens.get(name) ?? 0;

function fresh<T>(d: unknown, now: number, maxAge: number): d is { v: T; at: number } {
  if (!d || typeof d !== 'object' || !('v' in d)) return false;
  const at = (d as { at?: unknown }).at;
  return typeof at === 'number' && now - at < maxAge;
}

async function fill<T>(name: string, load: () => Promise<T>, maxAge: number): Promise<T> {
  const g = gen(name);
  const now = Date.now();
  let store: SnapshotStore | null = null;
  let found: { data: unknown; etag?: string } | null = null;
  try {
    store = await storeFor();
    found = store ? await store.get(name) : null;
  } catch (e) {
    console.error(`snapshot ${name}: read failed, using the database`, e instanceof Error ? e.message : e);
    store = null;
  }
  let v: T;
  if (found && fresh<T>(found.data, now, maxAge)) {
    v = found.data.v;
  } else {
    v = await load();
    if (store && g === gen(name)) {
      const saved: Stored<T> = { v, at: Date.now() };
      await store.setIf(name, saved, found?.etag).catch((e) => console.error(`snapshot ${name}: save failed`, e instanceof Error ? e.message : e));
    }
  }
  if (g === gen(name)) memory.set(name, { at: Date.now(), v, gen: g });
  return v;
}

/** The snapshot `name`, from memory, Blobs or (missing, dropped or too old) `load`. */
export async function snapshot<T>(name: string, load: () => Promise<T>, maxAge = MAX_AGE_MS): Promise<T> {
  const m = memory.get(name);
  if (m && m.gen === gen(name) && Date.now() - m.at < MEMORY_MS) return m.v as T;
  let p = loading.get(name) as Promise<T> | undefined;
  if (!p) {
    p = fill(name, load, maxAge).finally(() => {
      if (loading.get(name) === p) loading.delete(name);
    });
    loading.set(name, p);
  }
  return p;
}

/**
 * What a snapshot holds has changed: this instance reads it again at once, others within MEMORY_MS.
 * A failed drop is logged; the snapshot then refreshes at its maximum age.
 */
export async function dropSnapshot(name: string): Promise<void> {
  gens.set(name, gen(name) + 1);
  memory.delete(name);
  loading.delete(name);
  try {
    const store = await storeFor();
    if (store) await store.set(name, { stale: true, at: Date.now() } satisfies Stored<never>);
  } catch (e) {
    console.error(`snapshot ${name}: drop failed; it refreshes within ${MAX_AGE_MS / 3600_000} hours`, e);
  }
}
