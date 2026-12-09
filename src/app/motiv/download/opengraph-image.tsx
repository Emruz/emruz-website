// Link preview image (#130). This page sets its own openGraph (pageMetadata), which replaces the image it would
// inherit from /motiv, so it needs its own route.
import { ogImage, OG_CONTENT_TYPE, OG_SIZE } from '@/lib/server/og-image';

export const alt = 'Download Motiv';
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return ogImage({ name: 'Download Motiv', tagline: 'For Mac, Windows and Linux', motiv: true });
}
