import 'server-only';
import { readTarGz } from './tar';
import { chatSettings, db, logEvent } from './host';
import {
  DRAFT, KB_PUBLIC_KEYS, buildPayload, compareVersions, diffBundles, isVersion, nextVersion, publicEntries, publicKeyOf, readKbFiles,
  sha256hex, sign, signingKeyFrom, type BundlePayload, type Envelope, type KbEntry,
} from './kb-core';
import { DRAFTS, MAIN, branchSha, commitOf, createRelease, ensureDrafts, kbConfigured, listReleases, listTags, mergeDrafts, syncDrafts, tarball } from './kb-github';

/**
 * Knowledge base versions (#98). Each release of emruz-kb is read once, its public entries are
 * signed as a bundle for the apps, and all its entries are stored for the website chat search.
 * The drafts branch is read the same way as version 'draft' (not signed) so admins can try it.
 */

export function signingKey() {
  const k = signingKeyFrom(process.env.KB_SIGNING_KEY, process.env.KB_SIGNING_KID);
  if (!k) return null;
  const pinned = KB_PUBLIC_KEYS[k.kid];
  if (!pinned || pinned !== publicKeyOf(k.key)) throw new Error(`KB_SIGNING_KEY does not match the pinned public key for ${k.kid}`);
  return k;
}

export interface VersionRow {
  version: string;
  commit_sha: string;
  published_at: Date | null;
  ingested_at: Date;
  entries: number;
  sha256: string;
  kid: string | null;
  problems: string[];
}

/** Read the repo at a commit and store it as a version. Releases are signed; the draft is not. */
export async function ingest(version: string, commit: string, publishedAt: Date | null): Promise<VersionRow> {
  const isDraft = version === DRAFT;
  const key = isDraft ? null : signingKey();
  if (!isDraft && !key) throw new Error('KB_SIGNING_KEY and KB_SIGNING_KID are not set, so releases cannot be signed');
  const files = readTarGz(await tarball(commit));
  const { entries, synonyms, problems } = readKbFiles(files);
  const payload = buildPayload({
    version,
    commit,
    published_at: publishedAt?.toISOString() ?? null,
    entries: publicEntries(entries),
    synonyms,
  });
  const env: Envelope | null = key ? sign(payload, key.key, key.kid) : null;
  const sql = db();
  await sql.begin(async (tx) => {
    await tx`delete from kb_versions where version = ${version}`;
    await tx`insert into kb_versions (version, commit_sha, published_at, entries, payload, sha256, kid, signature, synonyms, problems)
      values (${version}, ${commit}, ${publishedAt}, ${entries.length}, ${payload}, ${sha256hex(payload)}, ${env?.kid ?? null},
        ${env?.signature ?? null}, ${tx.json(synonyms as never)}, ${tx.json(problems as never)})`;
    for (const e of entries) {
      await tx`insert into kb_entries (version, key, question, also, answer, audience, source_path, tags, actions, products, featured, sort)
        values (${version}, ${e.key}, ${e.question}, ${e.also ?? []}, ${e.answer}, ${e.audience}, ${e.source}, ${e.tags}, ${e.actions}, ${e.products},
          ${e.featured}, ${e.sort})`;
    }
  });
  if (problems.length) console.error(`kb: ${version} has ${problems.length} problem(s):\n${problems.join('\n')}`);
  const [row] = await sql<VersionRow[]>`select version, commit_sha, published_at, ingested_at, entries, sha256, kid, problems from kb_versions where version = ${version}`;
  return row;
}

/** Published versions, newest first. */
export async function listVersions(): Promise<VersionRow[]> {
  const rows = await db()<VersionRow[]>`select version, commit_sha, published_at, ingested_at, entries, sha256, kid, problems
    from kb_versions where version <> ${DRAFT}`;
  return rows.sort((a, b) => compareVersions(b.version, a.version));
}

export async function draftRow(): Promise<VersionRow | null> {
  const [r] = await db()<VersionRow[]>`select version, commit_sha, published_at, ingested_at, entries, sha256, kid, problems
    from kb_versions where version = ${DRAFT}`;
  return r ?? null;
}

const CURRENT_TTL_MS = 30_000;
let currentCache: { at: number; version: string | null } | null = null;

/** The version the site serves: the held release if there is one and it was read, else the newest. */
export async function currentVersion(): Promise<string | null> {
  if (currentCache && Date.now() - currentCache.at < CURRENT_TTL_MS) return currentCache.version;
  const hold = (await chatSettings()).kbHold;
  const versions = (await db()<{ version: string }[]>`select version from kb_versions where version <> ${DRAFT}`).map((r) => r.version).filter(isVersion);
  const version = hold && versions.includes(hold) ? hold : versions.sort(compareVersions).at(-1) ?? null;
  currentCache = { at: Date.now(), version };
  return version;
}

export const clearCurrentCache = () => {
  currentCache = null;
};

export async function bundleEnvelope(version: string): Promise<Envelope | null> {
  const [r] = await db()<{ payload: string; kid: string; signature: string }[]>`
    select payload, kid, signature from kb_versions where version = ${version} and signature is not null`;
  return r ? { format: 'emruz-kb-signed/1', alg: 'Ed25519', kid: r.kid, payload: Buffer.from(r.payload, 'utf8').toString('base64url'), signature: r.signature } : null;
}

export async function payloadOf(version: string): Promise<BundlePayload | null> {
  const [r] = await db()<{ payload: string }[]>`select payload from kb_versions where version = ${version}`;
  return r ? (JSON.parse(r.payload) as BundlePayload) : null;
}

/** Changes from one version to another, signed like a bundle. */
export async function changesEnvelope(from: string, to: string): Promise<Envelope | null> {
  const [a, b] = await Promise.all([payloadOf(from), payloadOf(to)]);
  const key = signingKey();
  if (!a || !b || !key || from === DRAFT || to === DRAFT) return null;
  return sign(JSON.stringify(diffBundles(a, b)), key.key, key.kid);
}

export async function entriesOf(version: string): Promise<KbEntry[]> {
  const rows = await db()<(Omit<KbEntry, 'source'> & { source_path: string | null })[]>`
    select key, question, also, answer, audience, source_path, tags, actions, products, featured, sort from kb_entries where version = ${version} order by key`;
  return rows.map(({ source_path, ...r }) => ({ ...r, source: source_path }));
}

// ---------- Following emruz-kb ----------

const SYNC_EVERY_MS = 15 * 60_000;
let lastSync = 0;
let syncing: Promise<string[]> | null = null;

/**
 * Read any published release not stored yet (newest five), for releases made outside the site.
 * When one was read (or when forced), bring drafts up to main if it has nothing of its own (#163).
 * At most every 15 minutes per instance unless forced. Never throws.
 */
export async function syncReleases(force = false): Promise<string[]> {
  if (!kbConfigured()) return [];
  if (!force && Date.now() - lastSync < SYNC_EVERY_MS) return [];
  if (syncing) return syncing;
  lastSync = Date.now();
  syncing = (async () => {
    try {
      const releases = (await listReleases()).filter((r) => !r.draft && !r.prerelease && isVersion(r.tag_name));
      const have = new Set((await listVersions()).map((v) => v.version));
      const missing = releases
        .filter((r) => !have.has(r.tag_name))
        .sort((a, b) => compareVersions(b.tag_name, a.tag_name))
        .slice(0, 5);
      const added: string[] = [];
      for (const r of missing) {
        await ingest(r.tag_name, await commitOf(r.tag_name), r.published_at ? new Date(r.published_at) : new Date());
        added.push(r.tag_name);
      }
      if (added.length) {
        clearCurrentCache();
        console.log(`kb: read ${added.join(', ')}`);
      }
      if (added.length || force) await catchUpDrafts();
      return added;
    } catch (e) {
      console.error('kb: release sync failed', e instanceof Error ? e.message : e);
      return [];
    } finally {
      syncing = null;
    }
  })();
  return syncing;
}

/** Fast-forward drafts to main when it has no edits of its own, and read the draft again (#163). */
async function catchUpDrafts() {
  try {
    const { state, sha } = await syncDrafts();
    if (state === 'forwarded') {
      await refreshDraft(sha);
      console.log(`kb: drafts moved up to ${MAIN}`);
    } else if (state === 'diverged') {
      console.warn(`kb: drafts is behind ${MAIN} and has its own changes; left as it is`);
    }
  } catch (e) {
    console.error('kb: drafts catch-up failed', e instanceof Error ? e.message : e);
  }
}

/**
 * Read the drafts branch again. After a save, pass the commit it made: right after a write GitHub
 * can still report the branch's previous commit, which would leave the draft stale (#100).
 * `force` reads it again even at the same commit, to repair a stale copy.
 */
export async function refreshDraft(commit?: string, force = false): Promise<VersionRow | null> {
  const sha = commit ?? (await branchSha(DRAFTS)) ?? (await branchSha(MAIN));
  if (!sha) return null;
  const current = await draftRow();
  if (!force && current?.commit_sha === sha) return current;
  return ingest(DRAFT, sha, null);
}

/**
 * Publish: merge drafts into main, tag the next version, create the release, then read and sign
 * it. Returns the new version.
 */
export async function publish(actor: string): Promise<{ version: string; entries: number; problems: string[] }> {
  if (!signingKey()) throw new Error('KB_SIGNING_KEY and KB_SIGNING_KID are not set');
  await ensureDrafts();
  await mergeDrafts(`Publish knowledge base (${actor.replace(/^admin:/, '')})`);
  const commit = await commitOf(MAIN);
  const latest = (await listVersions())[0];
  if (latest && latest.commit_sha === commit) throw new Error(`Nothing new to publish: ${latest.version} is already this commit.`);
  const version = nextVersion([...(await listTags()), ...(await listVersions()).map((v) => v.version)], new Date());
  await createRelease(version, commit, `Published from emruz.com by ${actor.replace(/^admin:/, '')}.`);
  const row = await ingest(version, commit, new Date());
  clearCurrentCache();
  await logEvent('kb_published', { version, commit, entries: row.entries }, { actor });
  return { version, entries: row.entries, problems: row.problems };
}
