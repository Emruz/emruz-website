// Link preview image (#130, #186)
import { ogImage, OG_CONTENT_TYPE, OG_SIZE } from '@/lib/server/og-image';

export const alt = 'Emruz products: Motiv, Motiv Brain, Emruz kits, Emruz Suite and Partner Workbench';
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return ogImage({ name: 'Emruz products', tagline: 'Motiv, Motiv Brain, Emruz kits, Emruz Suite and Partner Workbench' });
}
