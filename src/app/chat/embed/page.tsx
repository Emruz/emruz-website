import type { Metadata } from 'next';
import { getSite, SITE_KEY } from '@/modules/chat';
import { ChatEmbedFrame } from '@/modules/chat/ui';
import { SITE_URL } from '@/lib/server/config';

// The chat for another site (#99), framed by /chat/embed.js. See docs/chat-module.md.
export const metadata: Metadata = { title: 'Questions', robots: { index: false, follow: false } };

export default async function ChatEmbedPage({ searchParams }: { searchParams: Promise<{ site?: string }> }) {
  const { site: key } = await searchParams;
  // Nothing shows when the site is unknown or can't be read
  const site = key && SITE_KEY.test(key) ? await getSite(key).catch(() => null) : null;
  if (!site || !site.allowed_origins.length) return null;
  return <ChatEmbedFrame site={site.key} allowedOrigins={site.allowed_origins} origin={SITE_URL} />;
}
