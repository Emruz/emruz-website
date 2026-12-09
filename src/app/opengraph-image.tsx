// Link preview image (#130), shared by this segment's pages unless a deeper one has its own
import { ogImage, OG_CONTENT_TYPE, OG_SIZE } from '@/lib/server/og-image';

export const alt = 'Emruz: private AI tools';
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return ogImage({ name: 'Private AI tools', tagline: 'Motiv, Motiv Brain and Emruz kits' });
}
