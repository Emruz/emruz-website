import 'server-only';
import type { ChatHost } from '@/modules/chat/host';
import { audiencesFor } from '@/modules/chat/core';
import sitemap from '@/app/sitemap';
import { ASSISTANT_NAME, BRAND_NAME } from '@/lib/brand';
import { renderMarkdown } from '@/lib/markdown';
import { signInHref } from '@/lib/signin-next';
import { IS_PROD, SITE_URL } from './config';
import { passesBotCheck } from './bot-check';
import { db, logEvent, rateLimitCheck } from './db';
import { sendEmail } from './email';
import { hasImprovementConsent } from './privacy';
import { currentAccount, isAdmin } from './session';
import { siteSettings } from './settings';
import { staffRole } from './workbench';
import { partnerRole } from './partners';
import { grantActive, hasScope, verifyAccessToken } from './kits/oauth-core';
import { serverConfig, signingKeys } from './kits/server';
import { oauthStore } from './kits/store';

/**
 * emruz.com as the chat module's host (#99): how the module reaches this site's accounts,
 * settings, email, consent and database. Wired in with the "@chat-host" path in tsconfig.json.
 * The module gets nothing else from the site. See docs/chat-module.md.
 */
const host: ChatHost = {
  siteKey: 'emruz',
  siteName: BRAND_NAME,
  assistantName: ASSISTANT_NAME,
  siteUrl: SITE_URL,
  isProd: IS_PROD,
  db,
  rateLimit: rateLimitCheck,
  audit: (kind, detail, ids) => logEvent(kind, detail, ids ?? {}),
  async visitor() {
    const a = await currentAccount();
    if (!a) return { accountId: null, audiences: audiencesFor({ signedIn: false }) };
    const [staff, partner] = await Promise.all([staffRole(a), partnerRole(a)]);
    // An admin viewing the site as someone is not that person: their questions stay unlinked
    return { accountId: a.impersonatedBy ? null : a.id, audiences: audiencesFor({ signedIn: true, staff: !!staff, partner: !!partner, admin: isAdmin(a) }) };
  },
  hasImprovementConsent,
  async settings() {
    const s = await siteSettings();
    return { salesTo: s.salesTo, supportTo: s.supportTo, contactTo: s.contactTo, kbHold: s.kbHold };
  },
  // The visitor's lead confirmation is low priority, held once the day's budget is reached (#160)
  sendEmail: (to, subject, text, opts) =>
    sendEmail(to, subject, text, { replyTo: opts?.replyTo, kind: opts?.lowPriority ? 'chat-confirm' : 'chat' }).then(() => undefined),
  passesBotCheck: (fields) => passesBotCheck(fields, 'chat-lead'),
  renderMarkdown,
  signInHref,
  sitePageUrls: () => sitemap().map((e) => e.url),
  appTokenMetadataUrl: `${SITE_URL}/.well-known/oauth-protected-resource/api/mcp`,
  async verifyAppToken(token, scope) {
    const claims = await verifyAccessToken(signingKeys(), serverConfig, token, Date.now());
    if (!claims) return 'invalid';
    if (!hasScope(claims.scope, scope)) return 'insufficient_scope';
    if (!(await grantActive(oauthStore, claims))) return 'invalid';
    return { accountId: claims.sub, clientId: claims.client_id };
  },
  async accountEmail(accountId) {
    const [r] = await db()<{ email: string }[]>`select email from accounts where id = ${accountId} and deleted_at is null`;
    return r?.email ?? null;
  },
};

export default host;
