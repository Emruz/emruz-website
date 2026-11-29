/**
 * Weekly (#97): email the chat review digest, what people asked the Questions chat and what
 * needs an answer, to the chat digest addresses in site settings (or the security alert
 * addresses, or ADMIN_EMAILS). Skipped in a week with no questions and no Ask Emruz waiting.
 * Standalone (no Next.js imports) because Netlify bundles functions separately.
 */
import postgres from 'postgres';
import { DIGEST_DAYS, digestEmail, digestIsEmpty, digestRecipients, normSql, orgDigestEmail, type DigestData } from '../../src/modules/chat/digest';

const LOW_RATED_DAYS = 30;

async function send(addr: string, mail: { subject: string; text: string }, replyTo: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.log(`--- chat digest to ${addr}: ${mail.subject}\n${mail.text}`);
    return;
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: process.env.EMAIL_FROM || 'Emruz <no-reply@emruz.com>', to: [addr], subject: mail.subject, text: mail.text, reply_to: replyTo }),
  });
  if (!res.ok) console.error(`chat-digest: send to ${addr} failed: ${res.status}`);
}

/** Each customer organization's digest, to its owners (#102). Skipped for a quiet week. */
async function orgDigests(sql: ReturnType<typeof postgres>, siteUrl: string) {
  const norm = sql.unsafe(normSql('question'));
  const orgs = await sql<{ key: string; name: string }[]>`select key, name from chat_orgs where kind = 'customer' and active`;
  for (const org of orgs) {
    const [t] = await sql<{ questions: number; answered: number; unanswered: number; up: number; down: number; leads: number; low_rated: number }[]>`
      select count(*)::int as questions, count(*) filter (where answer_kind <> 'none')::int as answered,
        count(*) filter (where answer_kind = 'none')::int as unanswered,
        count(*) filter (where rating = 1)::int as up, count(*) filter (where rating = -1)::int as down,
        (select count(*)::int from chat_leads where org = ${org.key} and status = 'confirmed' and created_at > now() - make_interval(days => ${DIGEST_DAYS})) as leads,
        (select count(*)::int from (select faq_key from chat_logs where org = ${org.key} and rating is not null and rated_at > now() - make_interval(days => ${LOW_RATED_DAYS})
           group by faq_key having count(*) filter (where rating = -1) > 0 and count(*) filter (where rating = -1) >= count(*) filter (where rating = 1)) x) as low_rated
      from chat_logs where org = ${org.key} and at > now() - make_interval(days => ${DIGEST_DAYS})`;
    if (!t.questions) continue;
    const top = await sql<{ question: string; count: number }[]>`
      select min(question) as question, count(*)::int as count from chat_logs
      where org = ${org.key} and answer_kind = 'none' and at > now() - make_interval(days => ${DIGEST_DAYS})
        and not exists (select 1 from chat_org_review_done d where d.org = ${org.key} and d.question_norm = ${norm})
      group by ${norm} order by count desc limit 10`;
    const owners = await sql<{ email: string }[]>`
      select a.email from chat_members m join accounts a on a.id = m.account_id and a.deleted_at is null
      where m.org = ${org.key} and m.role = 'owner' limit 20`;
    const mail = orgDigestEmail(org, {
      questions: t.questions, answered: t.answered, unanswered: t.unanswered, ratedUp: t.up, ratedDown: t.down, leads: t.leads, lowRated: t.low_rated, top,
    }, siteUrl);
    for (const o of owners) await send(o.email, mail, 'info@emruz.com');
  }
}

const chatDigest = async () => {
  const url = process.env.DATABASE_URL || process.env.NETLIFY_DB_URL;
  if (!url) return new Response('No database configured', { status: 500 });
  const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
  try {
    const siteUrl = (process.env.SITE_URL || process.env.URL || 'https://emruz.com').replace(/\/$/, '');
    try {
      await orgDigests(sql, siteUrl);
    } catch (e) {
      console.error('chat-digest: customer digests failed', e);
    }
    const norm = sql.unsafe(normSql('question'));
    const [t] = await sql<{ questions: number; answered: number; unanswered: number; up: number; down: number }[]>`
      select count(*)::int as questions, count(*) filter (where answer_kind <> 'none')::int as answered,
        count(*) filter (where answer_kind = 'none')::int as unanswered,
        count(*) filter (where rating = 1)::int as up, count(*) filter (where rating = -1)::int as down
      from chat_logs where org = 'emruz' and at > now() - make_interval(days => ${DIGEST_DAYS})`;
    const top = await sql<{ question: string; count: number }[]>`
      select min(question) as question, count(*)::int as count from chat_logs
      where org = 'emruz' and answer_kind = 'none' and at > now() - make_interval(days => ${DIGEST_DAYS})
        and not exists (select 1 from chat_review_done d where d.question_norm = ${norm})
      group by ${norm} order by count desc limit 10`;
    const [c] = await sql<{ asks: number; low_rated: number; leads: number }[]>`
      select (select count(*)::int from ask_emruz where status = 'new') as asks,
        (select count(*)::int from (select faq_key from chat_logs where org = 'emruz' and rating is not null and rated_at > now() - make_interval(days => ${LOW_RATED_DAYS})
           group by faq_key having count(*) filter (where rating = -1) > 0
             and count(*) filter (where rating = -1) >= count(*) filter (where rating = 1)) x) as low_rated,
        (select count(*)::int from chat_leads where org = 'emruz' and status = 'confirmed' and created_at > now() - make_interval(days => ${DIGEST_DAYS})) as leads`;
    const data: DigestData = {
      questions: t.questions, answered: t.answered, unanswered: t.unanswered, ratedUp: t.up, ratedDown: t.down,
      leads: c.leads, asks: c.asks, lowRated: c.low_rated, top,
    };
    if (digestIsEmpty(data)) {
      console.log('chat-digest: nothing to report');
      return new Response('nothing to report');
    }
    const settings = Object.fromEntries(
      (await sql<{ key: string; value: string }[]>`select key, value from site_settings where key in ('chat_digest_to', 'alert_emails', 'email_reply_to')`).map((r) => [r.key, r.value]),
    );
    const to = digestRecipients(settings, process.env.ADMIN_EMAILS);
    if (!to.length) {
      console.error('chat-digest: no recipients (set Chat digest to on /admin/settings)');
      return new Response('no recipients');
    }
    const mail = digestEmail(data, siteUrl);
    for (const addr of to) await send(addr, mail, settings.email_reply_to || 'info@emruz.com');
    console.log(`chat-digest: sent to ${to.length} address(es)`);
    return new Response('ok');
  } finally {
    await sql.end();
  }
};

export default chatDigest;

// Mondays 15:23 UTC (7:23 Pacific)
export const config = { schedule: '23 15 * * 1' };
