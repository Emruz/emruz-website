// Knowledge base drafts catch-up (#163): after a release made in GitHub from main, drafts is
// fast-forwarded (never forced) when it has nothing of its own, and left alone with a warning when
// it has. Runs kb-github against a stand-in GitHub API through KB_API_URL.
// Run: node --conditions=react-server --experimental-strip-types tests/kb-drafts-sync.test.mts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { registerHooks } from 'node:module';

registerHooks({
  resolve(spec, ctx, next) {
    if (spec === 'server-only') return { url: 'data:text/javascript,', shortCircuit: true };
    try {
      return next(spec, ctx);
    } catch (e) {
      if (spec.startsWith('.') && !/\.[cm]?[jt]sx?$|\.json$/.test(spec)) return next(`${spec}.ts`, ctx);
      throw e;
    }
  },
});

const MAIN = 'a'.repeat(40);
const DRAFTS_OLD = 'b'.repeat(40);
const world = { main: MAIN, drafts: DRAFTS_OLD, ahead: 0, behind: 1, patches: [] as { sha: string; force: unknown }[], seenAuth: '' };

const server = createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    world.seenAuth = String(req.headers.authorization ?? '');
    const url = req.url ?? '';
    const send = (status: number, data?: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(data === undefined ? '' : JSON.stringify(data));
    };
    if (req.method === 'GET' && url === '/repos/Emruz/emruz-kb/git/ref/heads/main') return send(200, { object: { sha: world.main } });
    if (req.method === 'GET' && url === '/repos/Emruz/emruz-kb/git/ref/heads/drafts') return send(200, { object: { sha: world.drafts } });
    if (req.method === 'GET' && url === '/repos/Emruz/emruz-kb/compare/main...drafts') return send(200, { ahead_by: world.ahead, behind_by: world.behind, files: [] });
    if (req.method === 'PATCH' && url === '/repos/Emruz/emruz-kb/git/refs/heads/drafts') {
      const b = JSON.parse(body);
      world.patches.push({ sha: b.sha, force: b.force });
      // GitHub refuses a non-fast-forward update without force
      if (world.ahead > 0) return send(422, { message: 'Update is not a fast forward' });
      world.drafts = b.sha;
      return send(200, { object: { sha: b.sha } });
    }
    send(404, { message: 'Not Found' });
  });
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const port = (server.address() as { port: number }).port;
process.env.KB_API_URL = `http://127.0.0.1:${port}/`;
process.env.KB_TOKEN = 'test-token';
process.env.KB_REPO = 'Emruz/emruz-kb';

const gh = await import('../src/modules/chat/kb-github.ts');

try {
  // Release made in GitHub from main; drafts has nothing of its own: fast-forward, never forced
  {
    const r = await gh.syncDrafts();
    assert.deepEqual(r, { state: 'forwarded', sha: MAIN });
    assert.deepEqual(world.patches, [{ sha: MAIN, force: false }]);
    assert.equal(world.drafts, MAIN);
    assert.equal(world.seenAuth, 'Bearer test-token');
    assert.deepEqual(await gh.syncDrafts(), { state: 'even', sha: MAIN }, 'nothing to do once caught up');
    assert.equal(world.patches.length, 1);
  }

  // Unpublished draft edits and main moved on: drafts is untouched
  {
    world.drafts = DRAFTS_OLD;
    world.ahead = 2;
    world.behind = 1;
    world.patches = [];
    assert.deepEqual(await gh.syncDrafts(), { state: 'diverged', sha: DRAFTS_OLD });
    assert.equal(world.patches.length, 0, 'no ref update when drafts has its own commits');
    assert.equal(world.drafts, DRAFTS_OLD);
  }

  // Draft edits waiting, main unchanged: the normal state, left alone, no warning
  {
    world.behind = 0;
    assert.deepEqual(await gh.syncDrafts(), { state: 'ahead', sha: DRAFTS_OLD });
    assert.equal(world.patches.length, 0);
  }

  // drafts gains a commit between the compare and the update: GitHub's 422 leaves it alone
  {
    world.ahead = 0;
    world.behind = 1;
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'PATCH') world.ahead = 1;
      return realFetch(input, init);
    }) as typeof fetch;
    try {
      assert.deepEqual(await gh.syncDrafts(), { state: 'diverged', sha: DRAFTS_OLD });
      assert.equal(world.drafts, DRAFTS_OLD);
    } finally {
      globalThis.fetch = realFetch;
    }
  }
} finally {
  server.close();
}

// ---------- Wiring ----------
{
  const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
  const flat = (s: string) => s.replace(/\s+/g, ' ');
  const github = flat(read('src/modules/chat/kb-github.ts'));
  assert.doesNotMatch(github, /force: true/, 'drafts is never force-moved');
  const store = flat(read('src/modules/chat/kb-store.ts'));
  assert.match(store, /if \(added\.length \|\| force\) await catchUpDrafts\(\);/, 'release sync and Check emruz-kb catch drafts up');
  assert.match(store, /if \(state === 'forwarded'\) \{ await refreshDraft\(sha\);/, 'the draft is read again after the fast-forward');
  const page = flat(read('src/app/admin/faq/page.tsx'));
  assert.ok(page.includes('The draft is behind main and has its own changes. Publish or merge them first.'));
  assert.match(page, /\(s\.aheadBy \?\? 0\) > 0 && \(s\.behindBy \?\? 0\) > 0/);
  assert.ok(page.includes('The draft matches the live version.'));
  const admin = flat(read('src/modules/chat/admin.ts'));
  assert.match(admin, /behindBy = c\.behind_by;/);
  const docs = flat(read('docs/kb-api.md'));
  assert.ok(docs.includes('Drafts catch-up (#163)'));
  assert.ok(docs.includes('never on `main`'));
}

console.log('kb drafts sync tests passed');
