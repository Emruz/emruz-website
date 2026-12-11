// Page metadata helpers (#130). Pages that set openGraph replace the layout's whole openGraph object, so they
// start from OPEN_GRAPH_BASE.
import type { Metadata } from 'next';

export const SITE_NAME = 'Emruz';

export const OPEN_GRAPH_BASE = { type: 'website', locale: 'en_US', siteName: SITE_NAME } as const;

/**
 * Metadata for a page people share: the link preview title is the page's own title, without the " | Emruz" that
 * the layout's template adds to the tab title. `absolute` skips the template on the tab title too, for titles that
 * already name Emruz. Setting openGraph also drops the image a parent segment's opengraph-image would give, so the
 * page's own segment needs an opengraph-image route.
 */
export function pageMetadata({
  title,
  description,
  absolute = false,
}: {
  title: string;
  description: string;
  absolute?: boolean;
}): Metadata {
  return {
    title: absolute ? { absolute: title } : title,
    description,
    openGraph: { ...OPEN_GRAPH_BASE, title, description },
    twitter: { card: 'summary_large_image', title, description },
  };
}
