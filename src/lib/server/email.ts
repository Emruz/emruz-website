import 'server-only';
import { createHmac } from 'node:crypto';
import { IS_PROD } from './config';
import { db } from './db';
import { decide, recipientHash, type EmailDecision, type EmailKind } from './email-core';
import { siteSettings } from './settings';

// Sends transactional email through Resend (RESEND_API_KEY, EMAIL_FROM).
// Without a key in development the message is printed to the server log.
// Every send is logged in email_log by kind (#149), low-priority kinds stop at the daily
// budget (/admin/settings), and `oncePerDays` skips a repeat to the same address.

export type { EmailKind } from './email-core';

export interface SendOptions {
  replyTo?: string;
  html?: string;
  kind?: EmailKind;
  /** Skip when this kind was sent to this address within this many days. */
  oncePerDays?: number;
  /** Narrows oncePerDays, for example to one waiting list, so another list still gets its confirmation. */
  scope?: string;
}

/** Key for the address hash in email_log, derived from LINK_SIGNING_SECRET (#149). */
function logKey(): string {
  const s = process.env.LINK_SIGNING_SECRET;
  if (!s || s.length < 32) {
    if (IS_PROD) throw new Error('LINK_SIGNING_SECRET is not set (32 characters or more)');
    return 'dev-only-email-log-key';
  }
  return createHmac('sha256', s).update('email-log-key').digest('hex');
}

async function logEmail(kind: EmailKind, toHash: string, status: 'sent' | 'failed' | 'held' | 'duplicate') {
  await db()`insert into email_log (kind, to_hash, status) values (${kind}, ${toHash}, ${status})`.catch((e) =>
    console.error('email log failed', e),
  );
}

/** Sends today (UTC day, as Resend counts them), and whether this kind went to this address lately. */
async function usage(kind: EmailKind, toHash: string, oncePerDays: number | undefined) {
  try {
    const [t] = await db()<{ today: number }[]>`
      select count(*)::int as today from email_log
      where status = 'sent' and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'`;
    let recent = false;
    if (oncePerDays) {
      const rows = await db()`select 1 from email_log where kind = ${kind} and to_hash = ${toHash} and status = 'sent'
        and created_at > now() - make_interval(days => ${oncePerDays}) limit 1`;
      recent = rows.length > 0;
    }
    return { today: t.today, recent };
  } catch (e) {
    // The log is only a guard; never block a sign-in link because it can't be read
    console.error('email usage check failed', e);
    return { today: 0, recent: false };
  }
}

export async function sendEmail(to: string, subject: string, text: string, opts: SendOptions = {}): Promise<EmailDecision> {
  const kind = opts.kind ?? 'other';
  const toHash = recipientHash(opts.scope ? `${opts.scope}:${to}` : to, logKey());
  const settings = await siteSettings();
  const { today, recent } = await usage(kind, toHash, opts.oncePerDays);
  const decision = decide(kind, today, settings.emailDailyBudget, recent);
  if (decision !== 'send') {
    await logEmail(kind, toHash, decision);
    return decision;
  }
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    if (IS_PROD) throw new Error('RESEND_API_KEY is not set');
    console.log(`\n--- email to ${to}: ${subject}\n${text}\n---\n`);
    await logEmail(kind, toHash, 'sent');
    return 'send';
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM || 'Emruz <no-reply@emruz.com>',
      to: [to],
      subject,
      text,
      ...(opts.html ? { html: opts.html } : {}),
      reply_to: opts.replyTo || settings.emailReplyTo,
    }),
  });
  if (!res.ok) {
    await logEmail(kind, toHash, 'failed');
    throw new Error(`Email send failed: ${res.status} ${await res.text()}`);
  }
  await logEmail(kind, toHash, 'sent');
  return 'send';
}

export interface BatchEmail {
  to: string;
  subject: string;
  text: string;
}

/**
 * Many emails through Resend's batch endpoint, 100 per request (#114). Returns how many were
 * accepted. A failed batch is logged and counted as not sent, so the caller can report it.
 * Batches are started by an admin, so the daily budget doesn't hold them; they are logged.
 */
export async function sendEmailBatch(mails: BatchEmail[]): Promise<number> {
  if (!mails.length) return 0;
  const key = process.env.RESEND_API_KEY;
  const hashKey = logKey();
  // One insert per chunk, not per recipient (#149 review)
  const logAll = async (chunk: BatchEmail[], status: 'sent' | 'failed') => {
    const hashes = chunk.map((m) => recipientHash(m.to, hashKey));
    await db()`insert into email_log (kind, to_hash, status) select 'batch', h, ${status} from unnest(${hashes}::text[]) as h`.catch((e) =>
      console.error('email log failed', e),
    );
  };
  if (!key) {
    if (IS_PROD) throw new Error('RESEND_API_KEY is not set');
    for (const m of mails) console.log(`\n--- email to ${m.to}: ${m.subject}\n${m.text}\n---\n`);
    await logAll(mails, 'sent');
    return mails.length;
  }
  const from = process.env.EMAIL_FROM || 'Emruz <no-reply@emruz.com>';
  const replyTo = (await siteSettings()).emailReplyTo;
  let sent = 0;
  for (let i = 0; i < mails.length; i += 100) {
    const chunk = mails.slice(i, i + 100);
    const res = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify(chunk.map((m) => ({ from, to: [m.to], subject: m.subject, text: m.text, reply_to: replyTo }))),
    });
    if (res.ok) {
      sent += chunk.length;
      await logAll(chunk, 'sent');
    } else {
      console.error(`Email batch failed: ${res.status} ${await res.text()}`);
      await logAll(chunk, 'failed');
    }
  }
  return sent;
}
