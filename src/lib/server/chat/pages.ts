import 'server-only';
import sitemap from '@/app/sitemap';
import { SITE_URL } from '../config';
import { db } from '../db';
import { pageText, sitemapPaths } from './core';

/**
 * Page text for the chat bot (#93). The public pages in the sitemap are fetched from this
 * site, a few at a time after chat requests, whenever a deploy changed the build or a page
 * is a week old. One instance indexes at a time (chat_sync.pages_claimed_at).
 */

/** Set at build time in next.config.ts. */
export const BUILD_ID = process.env.EMRUZ_BUILD_ID || 'dev';

const PER_RUN = 4;
const FETCH_TIMEOUT_MS = 8000;
const CHECK_EVERY_MS = 60_000;
const REFRESH_DAYS = 7;
let lastCheck = 0;

export const INDEXER_HEADER = 'x-emruz-indexer';

/** Index a few stale pages. Call from after(); it never throws. */
export async function refreshPageIndex(force = false): Promise<number> {
  if (!force && Date.now() - lastCheck < CHECK_EVERY_MS) return 0;
  lastCheck = Date.now();
  try {
    const paths = sitemapPaths(sitemap().map((e) => e.url));
    const sql = db();
    const fresh = await sql<{ path: string }[]>`
      select path from chat_pages where build_id = ${BUILD_ID} and fetched_at > now() - make_interval(days => ${REFRESH_DAYS})`;
    const done = new Set(fresh.map((r) => r.path));
    const stale = paths.filter((p) => !done.has(p));
    if (!stale.length) return 0;
    const [claim] = await sql`
      update chat_sync set pages_claimed_at = now()
      where id = 1 and (pages_claimed_at is null or pages_claimed_at < now() - interval '2 minutes')
      returning id`;
    if (!claim) return 0;
    let n = 0;
    try {
      await sql`delete from chat_pages where path <> all(${paths}::text[])`;
      for (const path of stale.slice(0, PER_RUN)) {
        const res = await fetch(`${SITE_URL}${path}`, {
          headers: { [INDEXER_HEADER]: '1', accept: 'text/html' },
          redirect: 'manual',
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        }).catch(() => null);
        const ok = !!res?.ok && (res.headers.get('content-type') ?? '').includes('text/html');
        if (!ok) console.error(`chat: could not index ${path} (${res?.status ?? 'no response'})`);
        // A page that can't be read is stored empty, so it is retried next build or week, not every minute
        const { title, body } = ok ? pageText(await res.text()) : { title: '', body: '' };
        await sql`
          insert into chat_pages (path, title, body, build_id, fetched_at) values (${path}, ${title || path}, ${body}, ${BUILD_ID}, now())
          on conflict (path) do update set title = excluded.title, body = excluded.body, build_id = excluded.build_id, fetched_at = now()`;
        n++;
      }
    } finally {
      await sql`update chat_sync set pages_claimed_at = null where id = 1`;
    }
    // More to do: let the next request continue straight away
    if (stale.length > PER_RUN) lastCheck = 0;
    return n;
  } catch (e) {
    console.error('chat: page index failed', e instanceof Error ? e.message : e);
    return 0;
  }
}
