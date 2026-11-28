// Knowledge base (#98): bundles built from Emruz/emruz-kb, their signatures, versions and changes.
// Pure apart from crypto: no database or network, so tests load it directly.
import 'server-only';
import crypto from 'node:crypto';
import { faqHash, parseFaqFile, parseSynonymsText, synonymsToText, type Faq, type Product } from './core';

export const KB_REPO_DEFAULT = 'Emruz/emruz-kb';
export const DRAFT = 'draft';
export const ENTRIES_DIR = 'entries';
export const SYNONYMS_FILE = 'synonyms.txt';

/** Bundle payload format. Apps check this before reading a bundle. */
export const BUNDLE_FORMAT = 'emruz-kb-bundle/1';
export const CHANGES_FORMAT = 'emruz-kb-changes/1';
/** The signed wrapper around a payload. */
export const ENVELOPE_FORMAT = 'emruz-kb-signed/1';

/**
 * Public keys the apps pin, by key ID: raw Ed25519 keys, base64url. A new key is added here before
 * the site signs with it, and an old one stays until every app has a release that knows the new one.
 */
export const KB_PUBLIC_KEYS: Readonly<Record<string, string>> = {
  'kb-202611': 'pSjqG5Cdpx7FjBm1KZmfxab4tygYIU_bj5x48_0TSUM',
};

// ---------- Versions ----------

const VERSION = /^v(\d{4})\.(\d{1,2})\.(\d{1,4})$/;
export const isVersion = (v: unknown): v is string => typeof v === 'string' && VERSION.test(v);

export function compareVersions(a: string, b: string): number {
  const x = VERSION.exec(a)!.slice(1).map(Number);
  const y = VERSION.exec(b)!.slice(1).map(Number);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

/** Next release tag: vYYYY.M.N, N counting up within the month (UTC). */
export function nextVersion(existing: string[], now: Date): string {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth() + 1;
  const n = existing
    .filter(isVersion)
    .map((v) => VERSION.exec(v)!.slice(1).map(Number))
    .filter(([vy, vm]) => vy === y && vm === m)
    .reduce((max, [, , vn]) => Math.max(max, vn), 0);
  return `v${y}.${m}.${n + 1}`;
}

// ---------- Bundles ----------

export interface KbEntry {
  key: string;
  question: string;
  /** Other ways people ask it (#100). Left out of bundles when empty, so older bundles have none. */
  also?: string[];
  answer: string;
  audience: string[];
  source: string | null;
  tags: string[];
  actions: string[];
  products: Product[];
  featured: boolean;
  sort: number;
}

export interface BundlePayload {
  format: typeof BUNDLE_FORMAT;
  version: string;
  commit: string;
  published_at: string | null;
  entries: KbEntry[];
  synonyms: { term: string; synonyms: string[] }[];
}

export const toEntry = (f: Faq): KbEntry => ({
  key: f.key,
  question: f.question,
  also: [...f.also],
  answer: f.answer,
  audience: [...f.audience],
  source: f.source,
  tags: [...f.tags],
  actions: [...f.actions],
  products: [...f.products],
  featured: f.featured,
  sort: f.sort,
});

export const toFaq = (e: KbEntry): Faq => ({ ...e, also: e.also ?? [], audience: e.audience as Faq['audience'] });

/**
 * The entries and synonyms in a checkout of emruz-kb: entries/*.md (one file per entry, named by
 * key, any folder depth) and synonyms.txt. Problems are listed; bad files are left out.
 */
export function readKbFiles(files: Map<string, Buffer>): { entries: KbEntry[]; synonyms: BundlePayload['synonyms']; problems: string[] } {
  const entries: KbEntry[] = [];
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const [p, buf] of [...files].sort(([a], [b]) => a.localeCompare(b))) {
    if (!p.startsWith(`${ENTRIES_DIR}/`) || !p.endsWith('.md')) continue;
    const name = p.split('/').pop()!;
    if (name.startsWith('_') || name.toLowerCase() === 'readme.md') continue;
    if (buf.length > 64 * 1024) {
      problems.push(`${p}: larger than 64 KB.`);
      continue;
    }
    const r = parseFaqFile(name, buf.toString('utf8'));
    if (!r.ok) problems.push(`${p}: ${r.problem.replace(`${name}: `, '')}`);
    else if (seen.has(r.faq.key)) problems.push(`${p}: the key ${r.faq.key} is used by another file.`);
    else {
      seen.add(r.faq.key);
      entries.push(toEntry(r.faq));
    }
  }
  let synonyms: BundlePayload['synonyms'] = [];
  const syn = files.get(SYNONYMS_FILE);
  if (syn) {
    const r = parseSynonymsText(syn.toString('utf8'));
    if (r.ok) synonyms = r.rows;
    else problems.push(`${SYNONYMS_FILE}: ${r.error}`);
  }
  return { entries, synonyms, problems };
}

/** The payload as stable JSON: entries by key, synonyms by term, keys in a fixed order. */
export function buildPayload(p: Omit<BundlePayload, 'format'>): string {
  const payload: BundlePayload = {
    format: BUNDLE_FORMAT,
    version: p.version,
    commit: p.commit,
    published_at: p.published_at,
    entries: [...p.entries]
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((e) => ({
        key: e.key, question: e.question, ...(e.also?.length ? { also: e.also } : {}), answer: e.answer, audience: e.audience, source: e.source, tags: e.tags,
        actions: e.actions, products: e.products, featured: e.featured, sort: e.sort,
      })),
    synonyms: [...p.synonyms].sort((a, b) => a.term.localeCompare(b.term)).map((s) => ({ term: s.term, synonyms: s.synonyms })),
  };
  return JSON.stringify(payload);
}

export const sha256hex = (s: string | Buffer) => crypto.createHash('sha256').update(s).digest('hex');

// ---------- Signing ----------

export interface Envelope {
  format: typeof ENVELOPE_FORMAT;
  alg: 'Ed25519';
  kid: string;
  /** The payload JSON, base64url. Verify the signature over these decoded bytes, then parse them. */
  payload: string;
  signature: string;
}

/** The signing key from KB_SIGNING_KEY: base64 PKCS8 DER (or a PEM). Null when not set. */
export function signingKeyFrom(raw: string | undefined, kid: string | undefined): { key: crypto.KeyObject; kid: string } | null {
  const body = (raw ?? '').replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '').replace(/\s+/g, '');
  if (!body || !kid) return null;
  const key = crypto.createPrivateKey({ key: Buffer.from(body, 'base64'), format: 'der', type: 'pkcs8' });
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('KB_SIGNING_KEY is not an Ed25519 key');
  return { key, kid };
}

/** Raw public key, base64url, for a private key: to check it matches the pinned one. */
export const publicKeyOf = (key: crypto.KeyObject) =>
  crypto.createPublicKey(key).export({ type: 'spki', format: 'der' }).subarray(-32).toString('base64url');

export function sign(payloadJson: string, key: crypto.KeyObject, kid: string): Envelope {
  const bytes = Buffer.from(payloadJson, 'utf8');
  return {
    format: ENVELOPE_FORMAT,
    alg: 'Ed25519',
    kid,
    payload: bytes.toString('base64url'),
    signature: crypto.sign(null, bytes, key).toString('base64url'),
  };
}

const SPKI_ED25519 = Buffer.from('302a300506032b6570032100', 'hex');

/** What an app does: check the key ID is pinned and the signature is good, then parse. Null when not. */
export function verifyEnvelope<T = unknown>(env: unknown, keys: Readonly<Record<string, string>> = KB_PUBLIC_KEYS): T | null {
  if (!env || typeof env !== 'object') return null;
  const e = env as Record<string, unknown>;
  if (e.format !== ENVELOPE_FORMAT || e.alg !== 'Ed25519' || typeof e.kid !== 'string' || !Object.hasOwn(keys, e.kid)) return null;
  if (typeof e.payload !== 'string' || typeof e.signature !== 'string') return null;
  try {
    const pub = crypto.createPublicKey({ key: Buffer.concat([SPKI_ED25519, Buffer.from(keys[e.kid], 'base64url')]), format: 'der', type: 'spki' });
    const bytes = Buffer.from(e.payload, 'base64url');
    if (!crypto.verify(null, bytes, pub, Buffer.from(e.signature, 'base64url'))) return null;
    return JSON.parse(bytes.toString('utf8')) as T;
  } catch {
    return null;
  }
}

// ---------- Changes between versions ----------

export interface ChangesPayload {
  format: typeof CHANGES_FORMAT;
  from: string;
  to: string;
  /** Entries added or changed in `to`, in full. */
  changed: KbEntry[];
  removed: string[];
  /** The whole synonyms list, when it changed; null when unchanged. */
  synonyms: BundlePayload['synonyms'] | null;
}

const entryHash = (e: KbEntry) => faqHash(toFaq(e));

export function diffBundles(from: BundlePayload, to: BundlePayload): ChangesPayload {
  const old = new Map(from.entries.map((e) => [e.key, entryHash(e)]));
  const next = new Set(to.entries.map((e) => e.key));
  const syn = (s: BundlePayload['synonyms']) => synonymsToText(s);
  return {
    format: CHANGES_FORMAT,
    from: from.version,
    to: to.version,
    changed: to.entries.filter((e) => old.get(e.key) !== entryHash(e)),
    removed: from.entries.filter((e) => !next.has(e.key)).map((e) => e.key).sort(),
    synonyms: syn(from.synonyms) === syn(to.synonyms) ? null : to.synonyms,
  };
}

/** Entries an app may hold: public product content for that product. Staff, partner and admin entries stay on the site. */
export const forApp = (entries: KbEntry[], product: Product) =>
  entries.filter((e) => e.products.includes(product) && e.audience.some((a) => a === 'public' || a === 'customer'));

/** The bundle served to apps: every entry for an app product that is public or for customers. */
export function publicEntries(entries: KbEntry[]): KbEntry[] {
  return entries.filter((e) => e.audience.some((a) => a === 'public' || a === 'customer'));
}

/** What a draft changes against the live version, entry by entry, for the admin page. */
export function draftDiff(live: KbEntry[], draft: KbEntry[]): { added: string[]; changed: string[]; removed: string[] } {
  const l = new Map(live.map((e) => [e.key, entryHash(e)]));
  const d = new Map(draft.map((e) => [e.key, entryHash(e)]));
  return {
    added: [...d.keys()].filter((k) => !l.has(k)).sort(),
    changed: [...d.keys()].filter((k) => l.has(k) && l.get(k) !== d.get(k)).sort(),
    removed: [...l.keys()].filter((k) => !d.has(k)).sort(),
  };
}

// ---------- Ask Emruz ----------

export const ASK_APPS = ['motiv', 'motiv-brain', 'website'] as const;
export type AskApp = (typeof ASK_APPS)[number];
export const MAX_ASK_QUESTION = 2000;
/** Extra details the user approved, such as the OS or the KB entry they read. Small and flat. */
export const MAX_ASK_DETAILS = 10;

export interface AskInput {
  app: AskApp;
  appVersion: string | null;
  kbVersion: string | null;
  question: string;
  details: Record<string, string>;
}

/**
 * Check an Ask Emruz request. The app shows the user exactly this before sending, so anything
 * unexpected is refused rather than dropped: what is stored is what they saw.
 */
export function parseAsk(body: unknown): { ok: true; ask: AskInput } | { ok: false; error: string } {
  const bad = (error: string) => ({ ok: false as const, error });
  if (!body || typeof body !== 'object' || Array.isArray(body)) return bad('Expected a JSON object.');
  const b = body as Record<string, unknown>;
  const allowed = ['app', 'app_version', 'kb_version', 'question', 'details', 'approved'];
  const extra = Object.keys(b).find((k) => !allowed.includes(k));
  if (extra) return bad(`Unknown field "${extra.slice(0, 40)}".`);
  if (b.approved !== true) return bad('The user must approve what is sent (approved: true).');
  if (typeof b.app !== 'string' || !(ASK_APPS as readonly string[]).includes(b.app)) return bad(`app must be one of ${ASK_APPS.join(', ')}.`);
  const question = typeof b.question === 'string' ? b.question.replace(/\r\n?/g, '\n').trim() : '';
  if (!question || question.length > MAX_ASK_QUESTION) return bad(`question is required, up to ${MAX_ASK_QUESTION} characters.`);
  const appVersion = b.app_version === undefined || b.app_version === null ? null : b.app_version;
  if (appVersion !== null && (typeof appVersion !== 'string' || !/^[A-Za-z0-9.+_-]{1,40}$/.test(appVersion))) return bad('app_version is not a version.');
  const kbVersion = b.kb_version === undefined || b.kb_version === null ? null : b.kb_version;
  if (kbVersion !== null && !isVersion(kbVersion)) return bad('kb_version is not a knowledge base version.');
  const details: Record<string, string> = {};
  if (b.details !== undefined && b.details !== null) {
    if (typeof b.details !== 'object' || Array.isArray(b.details)) return bad('details must be an object of short text values.');
    const entries = Object.entries(b.details as Record<string, unknown>);
    if (entries.length > MAX_ASK_DETAILS) return bad(`details can have up to ${MAX_ASK_DETAILS} items.`);
    for (const [k, v] of entries) {
      if (!/^[a-z][a-z0-9_]{0,39}$/.test(k)) return bad(`details: "${k.slice(0, 40)}" is not a valid name.`);
      if (typeof v !== 'string' || v.length > 500) return bad(`details.${k} must be text up to 500 characters.`);
      details[k] = v;
    }
  }
  return { ok: true, ask: { app: b.app as AskApp, appVersion: appVersion as string | null, kbVersion: kbVersion as string | null, question, details } };
}

export const ASK_RETENTION_MONTHS = 13;
