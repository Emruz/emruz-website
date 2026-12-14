import 'server-only';
import crypto from 'node:crypto';
import type postgres from 'postgres';
// The site that hosts the module provides this file; see docs/chat-module.md (tsconfig path "@chat-host")
import siteHost from '@chat-host';
import type { Audience } from './core';

/**
 * The chat module (#99) calls its host site only through this interface: who the visitor is,
 * settings, email, consent, the database and a few site facts. emruz.com implements it in
 * src/lib/server/chat-host.ts. Nothing else in src/modules/chat imports site code.
 */

export type Sql = ReturnType<typeof postgres>;

export interface ChatVisitor {
  /** The signed-in account, or null (also null while an admin views the site as someone). */
  accountId: string | null;
  audiences: Audience[];
}

export interface ChatSettings {
  /** Leads about services, and call requests. */
  salesTo: string;
  /** Motiv and kits support, and Ask Emruz. */
  supportTo: string;
  /** Everything else. */
  contactTo: string;
  /** Knowledge base release to serve instead of the newest. */
  kbHold: string | null;
}

export type AppTokenCheck = { accountId: string; clientId: string } | 'invalid' | 'insufficient_scope';

export interface ChatHost {
  /** This site's key on every row the module stores. */
  siteKey: string;
  /** Shown to visitors, as in "Confirm your request to Emruz". */
  siteName: string;
  /**
   * The host's assistant name, or null. When set, the default bot of the host's own site
   * (siteKey) shows this name instead of its stored one (#101: emruz.com reads it from emruz-brand).
   */
  assistantName: string | null;
  /** Public base URL, no trailing slash. */
  siteUrl: string;
  /** Production over https: secure cookies. */
  isProd: boolean;
  db(): Sql;
  /** Fixed-window rate limit. */
  rateLimit(key: string, limit: number, windowSeconds: number): Promise<{ ok: boolean; retryAfter: number }>;
  /** Audit log entry. */
  audit(kind: string, detail: Record<string, unknown>, ids?: { accountId?: string | null; actor?: string | null }): Promise<void>;
  /** The visitor of the current request (reads its cookies). */
  visitor(): Promise<ChatVisitor>;
  /** Improvement consent for the current request: needed to link questions with a browser ID. */
  hasImprovementConsent(): Promise<boolean>;
  settings(): Promise<ChatSettings>;
  /** lowPriority: mail to an address a visitor typed in, which the host may hold once its daily budget is reached. */
  sendEmail(to: string, subject: string, text: string, opts?: { replyTo?: string; lowPriority?: boolean }): Promise<void>;
  /** The host's bot check for a public form that sends email (#160): false for a bot, which gets a normal answer. */
  passesBotCheck(fields: { get(name: string): unknown }): Promise<boolean>;
  /** Markdown to sanitized HTML. */
  renderMarkdown(md: string): string;
  /** Where to send a signed-out visitor so they come back to `next`. */
  signInHref(next: string): string;
  /** Full URLs of the public pages whose text the chat can search (the sitemap). */
  sitePageUrls(): string[];
  /** Protected resource metadata URL for the www-authenticate header on Ask Emruz, or null. */
  appTokenMetadataUrl: string | null;
  /** An app's bearer token: whose it is, if valid and it has `scope`. */
  verifyAppToken(token: string, scope: string): Promise<AppTokenCheck>;
  /** An account's email, or null when it doesn't exist or was deleted. */
  accountEmail(accountId: string): Promise<string | null>;
}

export const chatHost = (): ChatHost => siteHost;

// ---------- Small helpers the module needs from no one ----------

export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');
export const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

/** The client IP behind Netlify or a proxy. */
export function clientIp(req: Request | { headers: Headers }): string {
  const h = req.headers;
  return h.get('x-nf-client-connection-ip') || h.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
}

/** A browser request from this site (or a server call with no Origin that isn't cross-site). */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return req.headers.get('sec-fetch-site') !== 'cross-site';
  return origin === chatHost().siteUrl || origin === new URL(req.url).origin;
}

// ---------- Short names the module files use ----------

export const db = () => chatHost().db();
export const siteKey = () => chatHost().siteKey;
export const siteUrl = () => chatHost().siteUrl;
export const assistantName = () => chatHost().assistantName;
export const isProd = () => chatHost().isProd;
export const logEvent = (kind: string, detail: Record<string, unknown> = {}, ids: { accountId?: string | null; actor?: string | null } = {}) =>
  chatHost().audit(kind, detail, ids);
export const rateLimitCheck = (key: string, limit: number, windowSeconds: number) => chatHost().rateLimit(key, limit, windowSeconds);
export const rateLimit = async (key: string, limit: number, windowSeconds: number) => (await rateLimitCheck(key, limit, windowSeconds)).ok;
export const sendEmail = (to: string, subject: string, text: string, opts?: { replyTo?: string; lowPriority?: boolean }) => chatHost().sendEmail(to, subject, text, opts);
export const passesBotCheck = (fields: { get(name: string): unknown }) => chatHost().passesBotCheck(fields);
export const chatSettings = () => chatHost().settings();
export const hasImprovementConsent = () => chatHost().hasImprovementConsent();
export const renderMarkdown = (md: string) => chatHost().renderMarkdown(md);
export const signInHref = (next: string) => chatHost().signInHref(next);
