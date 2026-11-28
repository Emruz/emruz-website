import { after } from 'next/server';
import { MAX_QUERY } from '@/lib/server/chat/core';
import { ask } from '@/lib/server/chat/faq';
import { kbError, kbJson, kbLimited, preflightKb } from '@/lib/server/kb/api';
import { currentVersion, syncReleases } from '@/lib/server/kb/store';

/**
 * Search the served knowledge base version (#98): public website entries only, as a visitor
 * who is not signed in sees them. The website chat calls the same search through /api/chat.
 */
export async function GET(req: Request) {
  const limited = await kbLimited(req, 'search', 30);
  if (limited) return limited;
  const q = (new URL(req.url).searchParams.get('q') ?? '').trim();
  if (!q || q.length > MAX_QUERY) return kbError(400, 'invalid_request', `Give q, up to ${MAX_QUERY} characters.`);
  after(() => syncReleases());
  const version = await currentVersion();
  const r = await ask(q, { audiences: ['public'], signedIn: false, version });
  const a = r.answer;
  return kbJson({
    version,
    answer:
      a.kind === 'faq'
        ? { kind: 'entry', key: a.key, question: a.question, html: a.html, source: a.href, confidence: a.confidence }
        : a.kind === 'page'
          ? { kind: 'page', path: a.path, title: a.title, snippet: a.snippet, confidence: a.confidence }
          : { kind: 'none', confidence: a.confidence },
    related: r.related,
  });
}

export const OPTIONS = preflightKb;
