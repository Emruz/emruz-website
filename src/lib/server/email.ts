import 'server-only';
import { IS_PROD } from './config';
import { siteSettings } from './settings';

// Sends transactional email through Resend (RESEND_API_KEY, EMAIL_FROM).
// Without a key in development the message is printed to the server log.

export async function sendEmail(to: string, subject: string, text: string, opts: { replyTo?: string; html?: string } = {}) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    if (IS_PROD) throw new Error('RESEND_API_KEY is not set');
    console.log(`\n--- email to ${to}: ${subject}\n${text}\n---\n`);
    return;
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
      reply_to: opts.replyTo || (await siteSettings()).emailReplyTo,
    }),
  });
  if (!res.ok) throw new Error(`Email send failed: ${res.status} ${await res.text()}`);
}

export interface BatchEmail {
  to: string;
  subject: string;
  text: string;
}

/**
 * Many emails through Resend's batch endpoint, 100 per request (#114). Returns how many were
 * accepted. A failed batch is logged and counted as not sent, so the caller can report it.
 */
export async function sendEmailBatch(mails: BatchEmail[]): Promise<number> {
  if (!mails.length) return 0;
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    if (IS_PROD) throw new Error('RESEND_API_KEY is not set');
    for (const m of mails) console.log(`\n--- email to ${m.to}: ${m.subject}\n${m.text}\n---\n`);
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
    if (res.ok) sent += chunk.length;
    else console.error(`Email batch failed: ${res.status} ${await res.text()}`);
  }
  return sent;
}
