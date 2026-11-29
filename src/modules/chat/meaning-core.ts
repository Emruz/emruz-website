// Meaning matching (#104): the pure parts, so tests load them directly.

export const MODEL_ID = 'Xenova/all-MiniLM-L6-v2';
export const MODEL_DIR_ENV = 'CHAT_MODEL_DIR';
export const DIMS = 384;

/** The texts an entry is fingerprinted from: its question, each other wording, and question with answer. */
export function entryTexts(e: { question: string; also?: string[] | null; answer: string }): string[] {
  return [e.question, ...(e.also ?? []), `${e.question} ${e.answer.replace(/[#*_`>[\]()]/g, ' ')}`.replace(/\s+/g, ' ').trim()];
}

/** Fingerprints stored as one flat array, DIMS numbers each. */
export const flatten = (vs: number[][]) => vs.flat();
export function unflatten(flat: number[] | null | undefined): number[][] {
  if (!flat?.length || flat.length % DIMS) return [];
  const out: number[][] = [];
  for (let i = 0; i < flat.length; i += DIMS) out.push(flat.slice(i, i + DIMS));
  return out;
}

/** Cosine similarity of unit vectors. */
export function dot(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length && i < b.length; i++) s += a[i] * b[i];
  return s;
}

/** How close a question is to an entry: its closest fingerprint. */
export const closeness = (q: number[], entry: number[][]) => (entry.length ? Math.max(...entry.map((v) => dot(q, v))) : 0);

export interface SemHit {
  key: string;
  sim: number;
}

/** Thresholds, tuned with npm run chat:eval (docs/chat-module.md). Off-topic questions stay under 0.35. */
export const SEM = {
  /** At or above this, the closest entry answers when it beats the next by `margin`. */
  answer: 0.62,
  margin: 0.04,
  /** At or above this, the closest entry answers when it is well ahead of the next, by `closeMargin`. */
  close: 0.45,
  closeMargin: 0.12,
  /** A word match needs at least this much closeness in meaning to stand. */
  floor: 0.3,
  /** Entries this close are offered as "Did you mean". */
  related: 0.3,
};

export type Decision =
  | { kind: 'answer'; key: string; confidence: number; by: 'meaning' | 'words' }
  | { kind: 'none'; ambiguous: boolean; related: string[] };

/**
 * Meaning and words together (#104). `sem` is every entry's closeness, best first; `words` is the
 * entry word matching would answer with (or null). Meaning answers when it is clear (close and ahead,
 * or closer still with a smaller lead); a word answer
 * stands only if its entry is also close in meaning; near ties and weak matches become "Did you mean".
 */
export function decide(sem: SemHit[], words: string | null, t = SEM): Decision {
  const [top, next] = sem;
  const related = sem.filter((s) => s.sim >= t.related).slice(0, 3).map((s) => s.key);
  const gap = top ? top.sim - (next?.sim ?? 0) : 0;
  if (top && ((top.sim >= t.answer && gap >= t.margin) || (top.sim >= t.close && gap >= t.closeMargin)))
    return { kind: 'answer', key: top.key, confidence: round(Math.max(top.sim, t.answer)), by: 'meaning' };
  // Too close to call by meaning: words can settle it between the close ones
  if (top && next && top.sim >= t.close && words && [top.key, next.key].includes(words))
    return { kind: 'answer', key: words, confidence: round(Math.max(sem.find((s) => s.key === words)!.sim, t.answer)), by: 'words' };
  if (top && top.sim >= t.answer) return { kind: 'none', ambiguous: true, related };
  if (words) {
    const w = sem.find((s) => s.key === words);
    if (w && w.sim >= t.floor) return { kind: 'answer', key: words, confidence: round(Math.max(w.sim, t.answer)), by: 'words' };
  }
  return { kind: 'none', ambiguous: false, related };
}

const round = (x: number) => Math.round(x * 100) / 100;
