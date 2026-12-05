'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createKb, saveBot, saveRoutes, saveSite, type RouteInput } from '@/modules/chat';
import { member, orgPath } from './member';

// Site, bot and route settings (#103). Owners only, with a recent sign-in.

const str = (f: FormData, k: string, max = 2000) => String(f.get(k) ?? '').slice(0, max);
const go = (path: string, msg: string, err = false): never => redirect(`${path}?${err ? 'err=1&' : ''}msg=${encodeURIComponent(msg)}`);
const failure = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again, and check the Netlify function log if it keeps failing.').slice(0, 300);

export async function saveSiteAction(form: FormData) {
  const org = str(form, 'org', 40);
  const original = str(form, 'original', 40);
  const back = orgPath(org, original ? `/settings/site/${original}` : '/settings/site/new');
  const { ctx } = await member(org, back, { write: true, owner: true });
  let r;
  try {
    r = await saveSite(
      ctx,
      { key: original || str(form, 'key', 40), name: str(form, 'name', 100), origins: str(form, 'origins', 4000), leadTo: str(form, 'lead_to', 254), privacyUrl: str(form, 'privacy_url', 400), active: form.get('active') === 'on' },
      !original,
    );
  } catch (e) {
    r = { ok: false as const, error: failure(e) };
  }
  if (!r.ok) go(back, r.error, true);
  revalidatePath(orgPath(org, '/settings'));
  go(orgPath(org, `/settings/site/${r.key}`), 'Saved. The chat uses it within a minute.');
}

export async function saveBotAction(form: FormData) {
  const org = str(form, 'org', 40);
  const original = str(form, 'original', 40);
  const back = orgPath(org, original ? `/settings/bot/${original}` : '/settings/bot/new');
  const { ctx } = await member(org, back, { write: true, owner: true });
  let r;
  try {
    r = await saveBot(
      ctx,
      {
        key: original || str(form, 'key', 40),
        name: str(form, 'name', 100),
        greeting: str(form, 'greeting', 400),
        color: str(form, 'color', 10),
        launcher: str(form, 'launcher', 60),
        kbs: [1, 2, 3, 4, 5].map((i) => str(form, `kb${i}`, 40)).filter(Boolean),
        active: form.get('active') === 'on',
      },
      !original,
    );
  } catch (e) {
    r = { ok: false as const, error: failure(e) };
  }
  if (!r.ok) go(back, r.error, true);
  revalidatePath(orgPath(org, '/settings'));
  go(orgPath(org, `/settings/bot/${r.key}`), 'Saved. The chat uses it within a minute.');
}

export async function createKbAction(form: FormData) {
  const org = str(form, 'org', 40);
  const back = orgPath(org, '/settings');
  const { ctx } = await member(org, back, { write: true, owner: true });
  let r;
  try {
    r = await createKb(ctx, { key: str(form, 'key', 40), name: str(form, 'name', 100) });
  } catch (e) {
    r = { ok: false as const, error: failure(e) };
  }
  if (!r.ok) go(back, r.error, true);
  go(back, `Added the ${r.key} knowledge base. Add entries to it, publish, then choose it for a bot.`);
}

export async function saveRoutesAction(form: FormData) {
  const org = str(form, 'org', 40);
  const site = str(form, 'site', 40);
  const back = orgPath(org, `/settings/site/${site}/routes`);
  const { ctx } = await member(org, back, { write: true, owner: true });
  const rows = Number(str(form, 'rows', 3)) || 0;
  const rules = Array.from({ length: Math.min(rows, 60) }, (_, i) => ({
    order: Number(str(form, `order${i}`, 6)) || (i + 1) * 10,
    match: (str(form, `match${i}`, 10) === 'pattern' ? 'pattern' : 'prefix') as RouteInput['match'],
    path: str(form, `path${i}`, 210),
    bot: str(form, `bot${i}`, 40),
    remove: form.get(`remove${i}`) === 'on',
  }))
    .filter((r) => !r.remove && (r.path.trim() || r.bot))
    .sort((a, b) => a.order - b.order)
    .map(({ match, path, bot }) => ({ match, path, bot }));
  let r;
  try {
    r = await saveRoutes(ctx, site, rules, str(form, 'default_bot', 40) || null);
  } catch (e) {
    r = { ok: false as const, error: failure(e) };
  }
  go(back, r.ok ? 'Routes saved. The chat uses them within a minute.' : r.error, !r.ok);
}
