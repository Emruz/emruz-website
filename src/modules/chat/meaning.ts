import 'server-only';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { MODEL_ID, MODEL_DIR_ENV } from './meaning-core';

/**
 * Meaning fingerprints (#104): a small open-source sentence model (all-MiniLM-L6-v2, quantized)
 * run on this server with Transformers.js. Nothing leaves the server. The model files are fetched
 * at build time (scripts/model-fetch.mjs) into models/; without them the chat matches words only.
 */

type Extractor = (texts: string[], opts: { pooling: 'mean'; normalize: boolean }) => Promise<{ tolist(): number[][] }>;

let loading: Promise<Extractor | null> | null = null;
let warned = false;

export function modelDir(): string {
  return process.env[MODEL_DIR_ENV] || path.join(process.cwd(), 'models');
}

/** Whether the model files are here. */
export const meaningAvailable = () => existsSync(path.join(modelDir(), MODEL_ID, 'onnx', 'model_quantized.onnx'));

async function extractor(): Promise<Extractor | null> {
  if (!loading) {
    loading = (async () => {
      if (!meaningAvailable()) {
        if (!warned) console.error(`chat: no meaning model in ${modelDir()}; matching words only. Run npm run model:fetch.`);
        warned = true;
        return null;
      }
      const t = await import('@huggingface/transformers');
      t.env.allowRemoteModels = false;
      t.env.allowLocalModels = true;
      t.env.localModelPath = `${modelDir()}/`;
      const pipe = await t.pipeline('feature-extraction', MODEL_ID, { dtype: 'q8' });
      return pipe as unknown as Extractor;
    })().catch((e) => {
      console.error('chat: the meaning model failed to load; matching words only', e);
      return null;
    });
  }
  return loading;
}

/** Unit-length fingerprints for texts, or null when the model isn't available. */
export async function embed(texts: string[]): Promise<number[][] | null> {
  if (!texts.length) return [];
  const ex = await extractor();
  if (!ex) return null;
  const out: number[][] = [];
  // Small batches keep memory flat on a function instance
  for (let i = 0; i < texts.length; i += 32) {
    const r = await ex(texts.slice(i, i + 32).map((t) => t.slice(0, 1000)), { pooling: 'mean', normalize: true });
    out.push(...r.tolist().map((v) => v.map((x) => Math.round(x * 1e5) / 1e5)));
  }
  return out;
}
