// Meaning matching (#104): the pure decision logic and its wiring.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { DIMS, closeness, decide, dot, entryTexts, flatten, SEM, unflatten } from '../src/modules/chat/meaning-core.ts';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// ---------- entryTexts ----------
{
  const t = entryTexts({ question: 'What is Motiv?', also: ['Tell me about Motiv'], answer: '**Motiv** is [an app](/motiv).' });
  assert.deepEqual(t.slice(0, 2), ['What is Motiv?', 'Tell me about Motiv'], 'question and other wordings first');
  assert.equal(t[2], 'What is Motiv? Motiv is an app /motiv .', 'question with answer, markdown stripped');
  assert.equal(entryTexts({ question: 'Q', answer: 'A' }).length, 2, 'no other wordings means two texts');
  assert.equal(entryTexts({ question: 'Q', also: null, answer: 'A' }).length, 2);
}

// ---------- flatten / unflatten / dot / closeness ----------
{
  const a = Array.from({ length: DIMS }, (_, i) => (i === 0 ? 1 : 0));
  const b = Array.from({ length: DIMS }, (_, i) => (i === 1 ? 1 : 0));
  const flat = flatten([a, b]);
  assert.equal(flat.length, DIMS * 2);
  assert.deepEqual(unflatten(flat), [a, b], 'round trip');
  assert.deepEqual(unflatten(null), []);
  assert.deepEqual(unflatten([]), []);
  assert.deepEqual(unflatten(flat.slice(1)), [], 'a broken array is ignored, not misread');
  assert.equal(dot(a, a), 1);
  assert.equal(dot(a, b), 0);
  assert.equal(closeness(a, [b, a]), 1, 'closest fingerprint counts');
  assert.equal(closeness(a, []), 0, 'no fingerprints, no closeness');
}

// ---------- decide ----------
{
  const hits = (...xs: [string, number][]) => xs.map(([key, sim]) => ({ key, sim }));

  // Clear meaning match answers even when words disagree or find nothing
  assert.deepEqual(decide(hits(['a', 0.8], ['b', 0.5]), null), { kind: 'answer', key: 'a', confidence: 0.8, by: 'meaning' });
  assert.equal((decide(hits(['a', 0.8], ['b', 0.5]), 'b') as { key: string }).key, 'a', 'clear meaning beats words');

  // Near tie: words settle it between the two close ones
  const tie = hits(['a', 0.7], ['b', 0.69], ['c', 0.2]);
  assert.deepEqual(decide(tie, 'b'), { kind: 'answer', key: 'b', confidence: 0.69, by: 'words' });
  // Words settle it among the entries near the top, not only the top two
  assert.deepEqual(decide(hits(['a', 0.8], ['b', 0.79], ['c', 0.78]), 'c'), { kind: 'answer', key: 'c', confidence: 0.78, by: 'words' });
  // Near tie with words pointing elsewhere: Did you mean
  const amb = decide(tie, 'c');
  assert.equal(amb.kind, 'none');
  assert.equal((amb as { ambiguous: boolean }).ambiguous, true);
  assert.deepEqual((amb as { related: string[] }).related, ['a', 'b'], 'only close entries offered');
  assert.equal((decide(tie, null) as { ambiguous: boolean }).ambiguous, true);

  // Closer tier: a smaller closeness answers only when well ahead of the next
  assert.deepEqual(decide(hits(['a', 0.5], ['b', 0.3]), null), { kind: 'answer', key: 'a', confidence: SEM.answer, by: 'meaning' });
  assert.deepEqual(decide(hits(['a', 0.5], ['b', 0.45]), null), { kind: 'none', ambiguous: false, related: ['a', 'b'] }, 'not far enough ahead');
  assert.equal(decide(hits(['a', 0.44], ['b', 0.1]), null).kind, 'none', 'under the closer tier');
  assert.ok(SEM.close > 0.35, 'off-topic questions (under 0.35 on the eval set) never answer');

  // Weak meaning: words settle it between the two close ones, or stand if somewhat close in meaning
  assert.deepEqual(decide(hits(['a', 0.5], ['b', 0.4]), 'b'), { kind: 'answer', key: 'b', confidence: SEM.answer, by: 'words' });
  assert.deepEqual(decide(hits(['a', 0.4], ['b', 0.35], ['c', 0.32]), 'c'), { kind: 'answer', key: 'c', confidence: SEM.answer, by: 'words' });
  assert.deepEqual(decide(hits(['a', 0.4], ['b', 0.35], ['c', 0.2]), 'c'), { kind: 'none', ambiguous: false, related: ['a', 'b'] }, 'a word match far off in meaning is dropped');
  assert.deepEqual(decide(hits(['a', 0.4], ['b', 0.35]), 'zzz'), { kind: 'none', ambiguous: false, related: ['a', 'b'] }, 'a word key not in the hits is dropped');

  // Nothing close
  assert.deepEqual(decide(hits(['a', 0.1]), null), { kind: 'none', ambiguous: false, related: [] });
  assert.deepEqual(decide([], null), { kind: 'none', ambiguous: false, related: [] });

  // Related is capped at three
  assert.equal((decide(hits(['a', 0.5], ['b', 0.5], ['c', 0.5], ['d', 0.5]), null) as { related: string[] }).related.length, 3);

  // Custom thresholds are honored (the eval script tunes them)
  assert.equal(decide(hits(['a', 0.5]), null, { ...SEM, answer: 0.45 }).kind, 'answer');
}

// ---------- Wiring ----------
{
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts.prebuild, 'node scripts/model-fetch.mjs', 'the build fetches the model');
  assert.ok(pkg.scripts['model:fetch'] && pkg.scripts['chat:eval'], 'model:fetch and chat:eval scripts');
  assert.match(pkg.dependencies['@huggingface/transformers'], /^\d+\.\d+\.\d+$/, 'runtime pinned exactly');

  const gi = read('.gitignore');
  assert.match(gi, /^\/models\/\*$/m, 'model files stay out of git');
  assert.match(gi, /^!\/models\/model\.lock\.json$/m, 'the checksum lock is committed');

  const gl = read('.gitleaks.toml');
  assert.match(gl, /useDefault = true/, 'gitleaks keeps its default rules');
  assert.deepEqual(gl.match(/paths = \[.*\]/g), ["paths = ['''^models/model\\.lock\\.json$''']"], 'only the model lock is allowlisted');
  assert.doesNotMatch(gl, /regexes|stopwords|commits/, 'no broader allowlist');

  const fetcher = read('scripts/model-fetch.mjs');
  assert.match(fetcher, /sha256/, 'downloads are checked against the lock');
  assert.match(fetcher, /NETLIFY/, 'strict on Netlify');

  const meaning = read('src/modules/chat/meaning.ts');
  assert.match(meaning, /allowRemoteModels\s*=\s*false/, 'the server never downloads models at run time');

  const handler = read('src/modules/chat/handlers/chat.ts');
  assert.match(handler, /!isProd\(\) && req\.headers\.has\('x-chat-eval-mode'\)/, 'eval mode is off in production');
  assert.match(handler, /if \(!evaluating\) \{\s*const blocked = await limited\(req\)/, 'only eval questions skip the rate limit');

  const next = read('next.config.ts');
  assert.match(next, /serverExternalPackages[\s\S]*@huggingface\/transformers[\s\S]*onnxruntime-node/);
  assert.match(next, /outputFileTracingIncludes/, 'the model ships with the function');

  const mig = read('netlify/database/migrations/041_chat_meaning.sql');
  assert.match(mig, /alter table kb_entries\s+add column if not exists vecs real\[\]/);
  assert.match(mig, /alter table chat_kb_entries add column if not exists vecs real\[\]/);
  assert.doesNotMatch(mig, /drop|not null/i, 'additive only, so a rollback works');

  for (const f of ['tests/fixtures/eval/emruz.json', 'tests/fixtures/eval/demo.json']) {
    assert.ok(existsSync(new URL(`../${f}`, import.meta.url)), f);
    const qs = JSON.parse(read(f));
    assert.ok(Array.isArray(qs.questions) && qs.questions.length >= 20, `${f} has questions`);
    assert.ok(qs.questions.every((x: { q: string; expect: string | null }) => typeof x.q === 'string' && 'expect' in x), `${f} entries have q and expect`);
  }
}

console.log('chat-meaning: ok');
