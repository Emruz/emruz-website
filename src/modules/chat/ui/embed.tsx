'use client';

import { createContext, useContext, type ReactNode } from 'react';
import Link from 'next/link';

/**
 * Embedded mode (#99): the widget runs in an iframe on the chat host for another site. Requests
 * carry the site key and the site's visitor token; links open on the host site in a new tab.
 */
export interface ChatEmbed {
  site: string;
  visitor: string | null;
  /** The host site's origin, for links. */
  origin: string;
  /** The framing page's path, and a bot it forces (data-bot), for routing (#100). */
  path: string | null;
  bot: string | null;
  onOpenChange(open: boolean): void;
}

const EmbedContext = createContext<ChatEmbed | null>(null);
export const EmbedProvider = ({ value, children }: { value: ChatEmbed; children: ReactNode }) => <EmbedContext.Provider value={value}>{children}</EmbedContext.Provider>;
export const useEmbed = () => useContext(EmbedContext);

/** Headers for the chat API: the site and visitor when embedded. */
export function chatHeaders(embed: ChatEmbed | null, extra: Record<string, string> = {}): Record<string, string> {
  if (!embed) return extra;
  return { ...extra, 'x-chat-site': embed.site, ...(embed.visitor ? { 'x-chat-visitor': embed.visitor } : {}) };
}

/** A site path as a full URL on the host, for links out of the iframe. */
export const hostUrl = (embed: ChatEmbed, href: string) => (href.startsWith('/') && !href.startsWith('//') ? `${embed.origin}${href}` : href);

/** A link to a page of the host site: a client-side link, or a new tab when embedded. */
export function ChatLink({ href, onClick, className, children }: { href: string; onClick?: () => void; className?: string; children: ReactNode }) {
  const embed = useEmbed();
  if (embed) {
    return (
      <a href={hostUrl(embed, href)} target="_blank" rel="noopener noreferrer" onClick={onClick} className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} onClick={onClick} className={className}>
      {children}
    </Link>
  );
}
