'use client';

import { createContext, useContext, type ReactNode } from 'react';
import Link from 'next/link';

/**
 * Embedded mode (#99): the widget runs in an iframe on the chat host for another site. Requests
 * carry the site key and the site's visitor token. Links in answers open on the customer's own
 * site, in the same tab (#100); only the chat's privacy notice opens on the chat host.
 */
export interface ChatEmbed {
  site: string;
  visitor: string | null;
  /** The chat host's origin, for its privacy notice. */
  origin: string;
  /** The framing page's origin (checked against the site's allowed origins): links go here. */
  pageOrigin: string;
  /** The framing page's path, and a bot it forces (data-bot), for routing (#100). */
  path: string | null;
  bot: string | null;
  onOpenChange(open: boolean): void;
  /** The closed button's size, so the framing page can fit the frame to it (#103). */
  onSize(width: number, height: number): void;
}

const EmbedContext = createContext<ChatEmbed | null>(null);
export const EmbedProvider = ({ value, children }: { value: ChatEmbed; children: ReactNode }) => <EmbedContext.Provider value={value}>{children}</EmbedContext.Provider>;
export const useEmbed = () => useContext(EmbedContext);

/** Headers for the chat API: the site and visitor when embedded. */
export function chatHeaders(embed: ChatEmbed | null, extra: Record<string, string> = {}): Record<string, string> {
  if (!embed) return extra;
  return { ...extra, 'x-chat-site': embed.site, ...(embed.visitor ? { 'x-chat-visitor': embed.visitor } : {}) };
}

const sitePath = (href: string) => href.startsWith('/') && !href.startsWith('//');

/** A path as a full URL on the site the chat is embedded in. */
export const pageUrl = (embed: ChatEmbed, href: string) => (sitePath(href) ? `${embed.pageOrigin}${href}` : href);

/** Follow a link from the chat: the embedding site's own pages in the same tab, other sites in a new one. */
export function openFromEmbed(embed: ChatEmbed, href: string) {
  if (sitePath(href)) window.open(pageUrl(embed, href), '_top');
  else window.open(href, '_blank', 'noopener,noreferrer');
}

/** A link to a page of the site: a client-side link, or the embedding site's page when embedded. */
export function ChatLink({ href, onClick, className, children }: { href: string; onClick?: () => void; className?: string; children: ReactNode }) {
  const embed = useEmbed();
  if (embed) {
    return (
      <a href={pageUrl(embed, href)} target={sitePath(href) ? '_top' : '_blank'} rel={sitePath(href) ? undefined : 'noopener noreferrer'} onClick={onClick} className={className}>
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
