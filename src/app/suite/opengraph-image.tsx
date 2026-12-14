// Link preview image (#130, #140)
import { ogImage, OG_CONTENT_TYPE, OG_SIZE } from '@/lib/server/og-image';

export const alt = 'Emruz Suite: Motiv Pro, Motiv Brain and Kit Pass in one purchase';
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return ogImage({ name: 'Emruz Suite', tagline: 'Motiv Pro, Motiv Brain and Kit Pass in one purchase' });
}
