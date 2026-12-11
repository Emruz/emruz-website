// Link preview images (#130): one branded card shared by the site and each product's opengraph-image route.
import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_CONTENT_TYPE = 'image/png';

// DESIGN.md colors: dark band, on-dark text, primary
const DARK = '#0F172B';
const ON_DARK = '#FFFFFF';
const ON_DARK_MUTED = '#99A1AF';
const PRIMARY = '#155DFC';

/** The Emruz mark from the favicon, drawn white (its light and dark style block is dropped). */
async function emruzLogo(): Promise<string> {
  const svg = await readFile(path.join(process.cwd(), 'src/app/icon.svg'), 'utf8');
  // nosemgrep: javascript.lang.security.html-in-template-string ON_DARK is a constant color and the SVG is our own icon file, drawn into a PNG, never page HTML
  const white = svg.replace(/<style>[\s\S]*?<\/style>/, '').replace('<svg ', `<svg fill="${ON_DARK}" `);
  return `data:image/svg+xml;base64,${Buffer.from(white).toString('base64')}`;
}

async function motivLogo(): Promise<string> {
  const svg = await readFile(path.join(process.cwd(), 'public/motiv/motiv-logo.svg'));
  return `data:image/svg+xml;base64,${svg.toString('base64')}`;
}

export type OgCard = {
  /** Large heading, such as the product name. */
  name: string;
  /** One line under the name. */
  tagline: string;
  /** Show the Motiv app icon beside the Emruz mark. */
  motiv?: boolean;
};

export async function ogImage({ name, tagline, motiv = false }: OgCard): Promise<ImageResponse> {
  const [emruz, product] = await Promise.all([emruzLogo(), motiv ? motivLogo() : Promise.resolve(null)]);
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: DARK,
          padding: '72px 80px',
          borderTop: `16px solid ${PRIMARY}`,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={emruz} width={96} height={96} alt="" />
          <span style={{ fontSize: 44, fontWeight: 700, color: ON_DARK }}>Emruz</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 40 }}>
          {product && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={product} width={160} height={160} alt="" />
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20, flex: 1 }}>
            <span style={{ fontSize: 80, fontWeight: 700, color: ON_DARK, lineHeight: 1.1 }}>{name}</span>
            <span style={{ fontSize: 36, color: ON_DARK_MUTED, lineHeight: 1.3 }}>{tagline}</span>
          </div>
        </div>
        <span style={{ fontSize: 30, color: ON_DARK_MUTED }}>emruz.com</span>
      </div>
    ),
    OG_SIZE,
  );
}
