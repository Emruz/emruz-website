import 'server-only';
import { KB_REPO_DEFAULT } from './kb-core';

/**
 * Emruz/emruz-kb through the GitHub API (#98), with KB_TOKEN: a fine-grained token with
 * Contents read and write on that repo only. Admin edits go to the drafts branch; publishing
 * merges drafts into main and creates a release.
 */

export const MAIN = 'main';
export const DRAFTS = 'drafts';
/** KB_API_URL points at another GitHub API, such as GitHub Enterprise or a local stand-in for tests. */
const API = (process.env.KB_API_URL || 'https://api.github.com').replace(/\/$/, '');
const TIMEOUT_MS = 15_000;

export const kbRepo = () => {
  const r = (process.env.KB_REPO || KB_REPO_DEFAULT).trim();
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(r)) throw new Error('KB_REPO must be owner/name');
  return r;
};

export const kbConfigured = () => !!process.env.KB_TOKEN;

export class GitHubError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function gh(path: string, init: RequestInit = {}): Promise<Response> {
  const token = process.env.KB_TOKEN;
  if (!token) throw new GitHubError(0, 'KB_TOKEN is not set');
  const res = await fetch(`${API}/repos/${kbRepo()}${path}`, {
    ...init,
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${token}`,
      'x-github-api-version': '2022-11-28',
      ...(init.body ? { 'content-type': 'application/json' } : {}),
      ...init.headers,
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  return res;
}

async function json<T>(path: string, init: RequestInit = {}, okStatuses: number[] = []): Promise<T | null> {
  const res = await gh(path, init);
  if (res.status === 404 && okStatuses.includes(404)) return null;
  if (res.status === 409 && okStatuses.includes(409)) return null;
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new GitHubError(res.status, `GitHub ${init.method ?? 'GET'} ${path.split('?')[0]}: ${res.status} ${detail.slice(0, 200)}`);
  }
  return res.status === 204 ? ({} as T) : ((await res.json()) as T);
}

export async function branchSha(branch: string): Promise<string | null> {
  const r = await json<{ object: { sha: string } }>(`/git/ref/heads/${branch}`, {}, [404, 409]);
  return r?.object.sha ?? null;
}

export interface FileInfo {
  sha: string;
  content: string;
}

export async function getFile(path: string, ref: string): Promise<FileInfo | null> {
  const r = await json<{ sha: string; content: string; encoding: string; type: string }>(
    `/contents/${encodePath(path)}?ref=${encodeURIComponent(ref)}`,
    {},
    [404],
  );
  if (!r || r.type !== 'file') return null;
  return { sha: r.sha, content: Buffer.from(r.content, 'base64').toString('utf8') };
}

const encodePath = (p: string) => p.split('/').map(encodeURIComponent).join('/');

/** Create or replace a file on a branch. Returns the new commit, or false when the file already had this content. */
export async function putFile(path: string, content: string, message: string, branch: string, author: { name: string; email: string }): Promise<string | false> {
  const existing = await getFile(path, branch);
  if (existing && existing.content === content) return false;
  const r = await json<{ commit: { sha: string } }>(`/contents/${encodePath(path)}`, {
    method: 'PUT',
    body: JSON.stringify({
      message,
      content: Buffer.from(content, 'utf8').toString('base64'),
      branch,
      ...(existing ? { sha: existing.sha } : {}),
      author,
      committer: author,
    }),
  });
  return r?.commit.sha ?? (await branchSha(branch)) ?? false;
}

/** Delete a file on a branch. Returns the new commit, or false when there was no such file. */
export async function deleteFile(path: string, message: string, branch: string, author: { name: string; email: string }): Promise<string | false> {
  const existing = await getFile(path, branch);
  if (!existing) return false;
  const r = await json<{ commit: { sha: string } }>(`/contents/${encodePath(path)}`, {
    method: 'DELETE',
    body: JSON.stringify({ message, sha: existing.sha, branch, author, committer: author }),
  });
  return r?.commit.sha ?? (await branchSha(branch)) ?? false;
}

export interface Compare {
  ahead_by: number;
  behind_by: number;
  files: { filename: string; status: string }[];
}

export async function compare(base: string, head: string): Promise<Compare> {
  const r = await json<Compare>(`/compare/${base}...${head}`);
  return { ahead_by: r!.ahead_by, behind_by: r!.behind_by, files: (r!.files ?? []).map((f) => ({ filename: f.filename, status: f.status })) };
}

/**
 * Where drafts stands against main (#163). 'even': same commit. 'forwarded': drafts had nothing of
 * its own and was moved up to main. 'ahead': drafts has edits waiting and main has nothing new.
 * 'diverged': drafts has its own edits and main moved on, so it is left alone.
 */
export type DraftsState = 'created' | 'even' | 'forwarded' | 'ahead' | 'diverged';

/**
 * Make sure the drafts branch exists, and when it has nothing of its own, fast-forward it to main
 * (never forced) so a change made straight on main, such as a release made in GitHub, is not
 * shown as removed in the draft or undone by the next publish.
 */
export async function syncDrafts(): Promise<{ state: DraftsState; sha: string }> {
  const main = await branchSha(MAIN);
  if (!main) throw new GitHubError(409, `${kbRepo()} has no ${MAIN} branch yet. Push the first commit to it.`);
  const drafts = await branchSha(DRAFTS);
  if (!drafts) {
    await json('/git/refs', { method: 'POST', body: JSON.stringify({ ref: `refs/heads/${DRAFTS}`, sha: main }) });
    return { state: 'created', sha: main };
  }
  if (drafts === main) return { state: 'even', sha: main };
  const c = await compare(MAIN, DRAFTS);
  if (c.ahead_by > 0) return { state: c.behind_by > 0 ? 'diverged' : 'ahead', sha: drafts };
  if (c.behind_by === 0) return { state: 'even', sha: drafts };
  // A ref update without force only succeeds as a fast-forward; 422 means drafts moved meanwhile
  const res = await gh(`/git/refs/heads/${DRAFTS}`, { method: 'PATCH', body: JSON.stringify({ sha: main, force: false }) });
  if (res.status === 422) return { state: 'diverged', sha: drafts };
  if (!res.ok) throw new GitHubError(res.status, `GitHub PATCH /git/refs/heads/${DRAFTS}: ${res.status} ${(await res.text().catch(() => '')).slice(0, 200)}`);
  return { state: 'forwarded', sha: main };
}

/** Make sure drafts exists and is caught up with main before an edit or a publish. */
export async function ensureDrafts(): Promise<void> {
  await syncDrafts();
}

/** Merge drafts into main. Returns the new main commit, or null when there was nothing to merge. */
export async function mergeDrafts(message: string): Promise<string | null> {
  const res = await gh('/merges', { method: 'POST', body: JSON.stringify({ base: MAIN, head: DRAFTS, commit_message: message }) });
  if (res.status === 204) return null;
  if (res.status === 409) throw new GitHubError(409, 'Drafts and main changed the same file. Resolve it in emruz-kb, then publish again.');
  if (!res.ok) throw new GitHubError(res.status, `GitHub merge: ${res.status} ${(await res.text()).slice(0, 200)}`);
  return ((await res.json()) as { sha: string }).sha;
}

export interface ReleaseInfo {
  tag_name: string;
  draft: boolean;
  prerelease: boolean;
  published_at: string | null;
  target_commitish: string;
}

export async function listReleases(): Promise<ReleaseInfo[]> {
  return (await json<ReleaseInfo[]>('/releases?per_page=50')) ?? [];
}

export async function listTags(): Promise<string[]> {
  return ((await json<{ name: string }[]>('/tags?per_page=100')) ?? []).map((t) => t.name);
}

export async function createRelease(tag: string, commit: string, body: string) {
  return json<ReleaseInfo>('/releases', {
    method: 'POST',
    body: JSON.stringify({ tag_name: tag, target_commitish: commit, name: tag, body, draft: false, prerelease: false, make_latest: 'true' }),
  });
}

/** The commit a tag or branch points to. */
export async function commitOf(ref: string): Promise<string> {
  const r = await json<{ sha: string }>(`/commits/${encodeURIComponent(ref)}`);
  return r!.sha;
}

const MAX_TARBALL = 10 * 1024 * 1024;

/** The repo at a commit as a .tar.gz (GitHub's archive; one top folder, stripped by readTarGz). */
export async function tarball(commit: string): Promise<Buffer> {
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error('tarball needs a full commit SHA');
  const res = await gh(`/tarball/${commit}`, { redirect: 'follow' });
  if (!res.ok) throw new GitHubError(res.status, `GitHub tarball: ${res.status}`);
  const len = Number(res.headers.get('content-length') ?? 0);
  if (len > MAX_TARBALL) throw new Error('knowledge base archive is too large');
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_TARBALL) throw new Error('knowledge base archive is too large');
  return buf;
}
