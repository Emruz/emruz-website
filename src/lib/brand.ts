/**
 * Brand values from Emruz/emruz-brand (#101), pinned as the git submodule vendor/emruz-brand.
 * Read at build time by JSON import, never fetched at runtime, so the site works offline.
 * Never hard-code these values; tests/brand.test.mts checks that the assistant name isn't
 * typed anywhere in src. Bumping the pin: docs/brand.md.
 */
import shared from '../../vendor/emruz-brand/shared.json' with { type: 'json' };
import emruz from '../../vendor/emruz-brand/products/emruz/brand.json' with { type: 'json' };

/** The assistant in Motiv, Motiv Brain and the emruz.com chat (shared.json assistant_name). */
export const ASSISTANT_NAME: string = shared.assistant_name;

/** The emruz.com brand (products/emruz/brand.json): name, site, colors, fonts and web tokens. */
export const BRAND = emruz;

/** The brand name as written (brand.json customer). */
export const BRAND_NAME: string = emruz.customer;
