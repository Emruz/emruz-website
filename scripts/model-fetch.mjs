#!/usr/bin/env node
// The chat's meaning model (#104): all-MiniLM-L6-v2 (Apache-2.0), quantized ONNX, from Hugging Face.
// Downloads into models/ (git-ignored) and checks each file against models/model.lock.json. The
// first run without a lock writes one; commit it so every later download is checked.
// On Netlify a failed download stops the build; elsewhere the chat falls back to matching words.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const MODEL = 'Xenova/all-MiniLM-L6-v2';
const REVISION = process.env.CHAT_MODEL_REVISION || 'main';
const FILES = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_quantized.onnx'];
const root = process.cwd();
const dir = path.join(process.env.CHAT_MODEL_DIR || path.join(root, 'models'), MODEL);
const lockPath = path.join(root, 'models', 'model.lock.json');
const strict = !!process.env.NETLIFY;
const lock = existsSync(lockPath) ? JSON.parse(readFileSync(lockPath, 'utf8')) : null;
const sha = (b) => createHash('sha256').update(b).digest('hex');

async function main() {
  const got = {};
  for (const f of FILES) {
    const dest = path.join(dir, f);
    const want = lock?.files?.[f];
    if (existsSync(dest) && want && sha(readFileSync(dest)) === want) {
      got[f] = want;
      continue;
    }
    const url = `https://huggingface.co/${MODEL}/resolve/${lock?.revision ?? REVISION}/${f}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    const h = sha(buf);
    if (want && h !== want) throw new Error(`${f}: checksum ${h} doesn't match the lock (${want})`);
    mkdirSync(path.dirname(dest), { recursive: true });
    writeFileSync(dest, buf);
    got[f] = h;
    console.log(`model: ${f} ${(buf.length / 1e6).toFixed(1)} MB`);
  }
  if (!lock) {
    mkdirSync(path.dirname(lockPath), { recursive: true });
    writeFileSync(lockPath, `${JSON.stringify({ model: MODEL, revision: REVISION, files: got }, null, 2)}\n`);
    console.log(`model: wrote ${path.relative(root, lockPath)}; commit it`);
  }
  console.log(`model: ${MODEL} ready in ${path.relative(root, dir)}`);
}

main().catch((e) => {
  console.error(`model: ${e.message}`);
  if (strict) process.exit(1);
  console.error('model: continuing without it; the chat will match words only');
});
