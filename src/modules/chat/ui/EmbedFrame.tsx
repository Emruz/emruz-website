'use client';

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import ChatWidget from './ChatWidget';
import { EmbedProvider, type ChatEmbed } from './embed';

/**
 * The chat inside another site's page (#99), on /chat/embed. It stays blank until the page that
 * framed it says hello from one of the site's allowed origins, so it can't be framed elsewhere
 * to trick people into clicking. Messages go only to that origin.
 */
const noSubscribe = () => () => {};

export default function EmbedFrame({ site, allowedOrigins, origin }: { site: string; allowedOrigins: string[]; origin: string }) {
  const [parent, setParent] = useState<{ origin: string; visitor: string | null; path: string | null; bot: string | null } | null>(null);
  // Opened on its own rather than framed (false while rendering on the server)
  const alone = useSyncExternalStore(noSubscribe, () => window.parent === window, () => false);

  useEffect(() => {
    if (window.parent === window) return;
    const onMessage = (e: MessageEvent) => {
      if (e.source !== window.parent || !allowedOrigins.includes(e.origin)) return;
      const d = e.data as { type?: string; site?: string; visitor?: unknown; path?: unknown; bot?: unknown };
      const path = typeof d?.path === 'string' && d.path.startsWith('/') && d.path.length <= 300 ? d.path : null;
      const bot = typeof d?.bot === 'string' && /^[a-z0-9][a-z0-9-]{0,39}$/.test(d.bot) ? d.bot : null;
      if (d?.type === 'emruz-chat:hello' && d.site === site) {
        setParent({ origin: e.origin, visitor: typeof d.visitor === 'string' && d.visitor.length <= 2048 ? d.visitor : null, path, bot });
      }
      // The framing page moved (a single-page site): the bot can change with it (#100)
      if (d?.type === 'emruz-chat:page') setParent((p) => (p && p.origin === e.origin ? { ...p, path } : p));
    };
    window.addEventListener('message', onMessage);
    // Nothing secret in this message (only the public site key, sent before the parent's origin is
    // known), so any parent may see it; the reply's origin is checked
    // nosemgrep: javascript.browser.security.wildcard-postmessage-configuration.wildcard-postmessage-configuration
    window.parent.postMessage({ type: 'emruz-chat:ready', site }, '*');
    return () => window.removeEventListener('message', onMessage);
  }, [site, allowedOrigins]);

  const embed = useMemo<ChatEmbed | null>(
    () =>
      parent && {
        site,
        visitor: parent.visitor,
        origin,
        pageOrigin: parent.origin,
        path: parent.path,
        bot: parent.bot,
        onOpenChange: (open) => window.parent.postMessage({ type: 'emruz-chat:open', open }, parent.origin),
        onSize: (width, height) => window.parent.postMessage({ type: 'emruz-chat:size', width, height }, parent.origin),
      },
    [parent, site, origin],
  );

  if (alone) return <p className="p-4 text-sm text-gray-700">This chat runs inside another site&apos;s page.</p>;
  if (!embed) return null;
  return (
    <EmbedProvider value={embed}>
      <ChatWidget />
    </EmbedProvider>
  );
}
