// Snapshots in Netlify Blobs (#179): a page view on a new instance reads Blobs, not the database;
// a change drops the snapshot so it shows within a minute, and an old read can't save over a change.
// Run: node --conditions=react-server --experimental-strip-types tests/snapshot.test.mts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MAX_AGE_MS, MEMORY_MS, dropSnapshot, setSnapshotStore, snapshot, type SnapshotStore } from '../src/lib/server/snapshot.ts';

/** A stand-in for Netlify Blobs with etags and conditional writes. */
function fakeBlobs() {
  const data = new Map<string, { data: unknown; etag: string }>();
  let n = 0;
  const s: SnapshotStore & { data: typeof data; reads: number } = {
    data,
    reads: 0,
    get: async (name) => (s.reads++, data.get(name) ?? null),
    setIf: async (name, v, etag) => {
      const cur = data.get(name);
      if (etag ? cur?.etag !== etag : !!cur) return false;
      data.set(name, { data: structuredClone(v), etag: `e${++n}` });
      return true;
    },
    set: async (name, v) => void data.set(name, { data: structuredClone(v), etag: `e${++n}` }),
  };
  return s;
}

const realNow = Date.now;
let clock = Date.parse('2026-12-20T12:00:00Z');
Date.now = () => clock;

const blobs = fakeBlobs();
setSnapshotStore(blobs);
let loads = 0;
let value = { open: true };
const load = async () => (loads++, structuredClone(value));

// First read anywhere: the database, then saved to Blobs
assert.deepEqual(await snapshot('s', load), { open: true });
assert.equal(loads, 1);
assert.ok(blobs.data.has('s'));
// Same instance: memory
await snapshot('s', load);
assert.equal(blobs.reads, 1);
// A new instance (empty memory): Blobs, no database
setSnapshotStore(blobs);
assert.deepEqual(await snapshot('s', load), { open: true });
assert.equal(loads, 1, 'a page view on a new instance does not wake the database');
// Memory lasts MEMORY_MS, then Blobs is read again (still no database)
clock += MEMORY_MS;
await snapshot('s', load);
assert.equal(loads, 1);
assert.equal(blobs.reads, 3);

// A change: dropped, read again from the database at once on this instance
value = { open: false };
await dropSnapshot('s');
assert.deepEqual(await snapshot('s', load), { open: false });
assert.equal(loads, 2);
// Another instance sees it within MEMORY_MS (its memory had the old value)
setSnapshotStore(blobs);
assert.deepEqual(await snapshot('s', load), { open: false });
assert.equal(loads, 2);

// Too old: read from the database again (safety net for a missed drop)
clock += MAX_AGE_MS;
setSnapshotStore(blobs);
await snapshot('s', load);
assert.equal(loads, 3);

// A read that started before a change can't save its old answer over it
{
  const b = fakeBlobs();
  setSnapshotStore(b);
  let release!: (v: { open: boolean }) => void;
  const slow = snapshot('t', () => new Promise((r) => (release = r)));
  await new Promise((r) => setTimeout(r, 0));
  await dropSnapshot('t');
  release({ open: true });
  assert.deepEqual(await slow, { open: true }, 'the caller still gets an answer');
  assert.deepEqual(b.data.get('t')?.data, { stale: true, at: clock }, 'the old answer was not saved');
  // Another instance that read just before the drop also fails its conditional save
  const before = structuredClone(b.data.get('t'));
  assert.equal(await b.setIf('t', { v: 1, at: clock }, 'e-old'), false);
  assert.deepEqual(b.data.get('t'), before);
}

// Blobs down: the database answers, and nothing breaks
{
  const broken: SnapshotStore = {
    get: async () => { throw new Error('blobs down'); },
    setIf: async () => { throw new Error('blobs down'); },
    set: async () => { throw new Error('blobs down'); },
  };
  setSnapshotStore(broken);
  const err = console.error;
  console.error = () => {};
  assert.deepEqual(await snapshot('u', async () => 42), 42);
  await dropSnapshot('u');
  console.error = err;
}

// Locally (no Blobs): memory only
setSnapshotStore(null);
let local = 0;
await snapshot('v', async () => ++local);
await snapshot('v', async () => ++local);
assert.equal(local, 1);

Date.now = realNow;
setSnapshotStore(undefined);

// Site settings come from the snapshot and a save drops it
const settings = readFileSync(new URL('../src/lib/server/settings.ts', import.meta.url), 'utf8');
assert.match(settings, /await snapshot\(SNAPSHOT, storedValues\)/);
assert.match(settings, /await dropSnapshot\(SNAPSHOT\)/);
assert.equal(MEMORY_MS, 60_000, 'agreed: a change shows everywhere within a minute');

console.log('snapshot: ok');
