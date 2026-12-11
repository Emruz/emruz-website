import 'server-only';
import { chatHost, chatSettings, db, randomToken, rateLimit, sendEmail, sha256, siteKey, siteUrl } from './host';
import { getSite } from './sites';
import { LEAD_REPEAT_DAYS, LEAD_UNCONFIRMED_DAYS, leadEmail, leadRoute, routeAddress, type CallSlot, type LeadInput } from './core';

/**
 * Chat leads and call requests (#96). Saved unconfirmed; the visitor confirms by an emailed
 * link, then the lead is sent to the sales or support address for its topic.
 */

export async function fileLead(
  l: LeadInput,
  ip: string,
  visitor: { accountId: string | null; sessionId: string | null },
  /** The site the lead came from (#99): its name goes in the email. The host site when left out. */
  site?: { key: string; name: string; org?: string; bot?: string | null },
): Promise<'sent' | 'limit' | 'repeat'> {
  const from = site ?? { key: siteKey(), name: chatHost().siteName };
  const who = visitor.accountId ? `a:${visitor.accountId}` : visitor.sessionId ? `s:${visitor.sessionId}` : null;
  if (!(await rateLimit(`chat-lead:ip:${ip}`, 5, 3600))) return 'limit';
  const sql = db();
  // One request per address and site a week (#160), like the other forms: nothing saved or sent again
  const [recent] = await sql`select 1 from chat_leads where site = ${from.key} and lower(email) = ${l.email}
    and created_at > now() - make_interval(days => ${LEAD_REPEAT_DAYS}) limit 1`;
  if (recent) return 'repeat';
  if (!(await rateLimit(`chat-lead:email:${l.email}`, 3, 86_400))) return 'limit';
  if (who && !(await rateLimit(`chat-lead:visitor:${who}`, 5, 86_400))) return 'limit';
  const token = randomToken(32);
  // Only link a log row this visitor could have made: recent, and not someone else's account
  const [log] = l.log
    ? await sql<{ id: string }[]>`select id from chat_logs where id = ${l.log} and at > now() - interval '1 day'
        and (account_id is null or account_id = ${visitor.accountId})`
    : [];
  await sql`insert into chat_leads (site, org, bot, kind, name, email, company, topic, time_zone, slots, note, confirm_token_hash, log_id, account_id, session_id, ip)
    values (${from.key}, ${from.org ?? siteKey()}, ${from.bot ?? null}, ${l.kind}, ${l.name}, ${l.email}, ${l.company}, ${l.topic}, ${l.timeZone}, ${sql.json(l.slots as never)}, ${l.note},
      ${sha256(token)}, ${log?.id ?? null}, ${visitor.accountId}, ${visitor.sessionId}, ${ip})`;
  const what = l.kind === 'call' ? 'call request' : 'request';
  await sendEmail(
    l.email,
    `Confirm your ${what} to ${from.name}`,
    `Thanks for getting in touch. Open this link within ${LEAD_UNCONFIRMED_DAYS} days and press Confirm to send your ${what} to our team:\n` +
      `${siteUrl()}/chat/confirm?token=${token}\n\n` +
      `If you didn't ask for this, ignore this email and nothing will happen.`,
    { lowPriority: true },
  );
  return 'sent';
}

interface LeadRow {
  id: string;
  kind: 'lead' | 'call';
  name: string;
  email: string;
  company: string | null;
  topic: string;
  time_zone: string | null;
  slots: CallSlot[];
  note: string | null;
  log_id: string | null;
  session_id: string | null;
  account_id: string | null;
  site: string;
}

/** Confirm by the emailed link, then send it to the right team. Null when the link is unknown, used or expired. */
export async function confirmLead(token: string): Promise<{ kind: 'lead' | 'call' } | null> {
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(token)) return null;
  const sql = db();
  const [l] = await sql<LeadRow[]>`
    update chat_leads set status = 'confirmed', confirmed_at = now(), confirm_token_hash = null
    where confirm_token_hash = ${sha256(token)} and status = 'unconfirmed'
      and created_at > now() - make_interval(days => ${LEAD_UNCONFIRMED_DAYS})
    returning id, site, kind, name, email, company, topic, time_zone, slots, note, log_id, session_id, account_id`;
  if (!l) return null;
  // Confirmed now: anything that fails below shows on /admin/leads as not emailed, and the visitor still sees success
  try {
    await notifyTeam(l);
  } catch (e) {
    console.error('chat lead notify failed', e);
  }
  return { kind: l.kind };
}

/** Link the visitor's chat questions to the confirmed email, then send the lead to the right team. */
async function notifyTeam(l: LeadRow) {
  const sql = db();
  await sql`update chat_logs set lead_email = ${l.email}
    where lead_email is null and at > now() - interval '1 day'
      and (id = ${l.log_id} or (${l.session_id}::text is not null and session_id = ${l.session_id}))`;
  const [q] = l.log_id ? await sql<{ question: string }[]>`select question from chat_logs where id = ${l.log_id}` : [];
  const settings = await chatSettings();
  // Another site's leads go to that site's address (#99), or to the host's contact address
  const other = l.site !== siteKey() ? await getSite(l.site) : null;
  const to = l.site === siteKey() ? routeAddress(leadRoute(l.kind, l.topic), settings) || settings.contactTo : other?.lead_to || settings.contactTo;
  await sql`update chat_leads set routed_to = ${to} where id = ${l.id}`;
  const mail = leadEmail(
    { kind: l.kind, name: l.name, email: l.email, company: l.company, topic: l.topic, timeZone: l.time_zone, slots: l.slots, note: l.note },
    { question: q?.question ?? null, adminUrl: `${siteUrl()}/admin/leads`, site: l.site === siteKey() ? null : (other?.name ?? l.site) },
  );
  await sendEmail(to, mail.subject, mail.text, { replyTo: l.email });
  await sql`update chat_leads set notified_at = now() where id = ${l.id}`;
}
