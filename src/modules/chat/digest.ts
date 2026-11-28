// Weekly chat review digest (#97). Pure, with no Next.js or server-only imports, so the
// chat-digest Netlify function and the tests both use it.

export const DIGEST_DAYS = 7;

/** SQL for a question normalized the same way everywhere: lowercase letters, numbers and single spaces. */
export const normSql = (col: string) => `trim(regexp_replace(regexp_replace(lower(${col}), '[^a-z0-9 ]+', ' ', 'g'), ' +', ' ', 'g'))`;

export interface DigestData {
  questions: number;
  answered: number;
  unanswered: number;
  ratedUp: number;
  ratedDown: number;
  leads: number;
  /** New Ask Emruz questions (#98). */
  asks: number;
  lowRated: number;
  top: { question: string; count: number }[];
}

const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;
const emails = (v: string | undefined | null) =>
  [...new Set((v ?? '').split(',').map((e) => e.trim().toLowerCase()).filter((e) => EMAIL.test(e)))];

/** Chat digest addresses, then security alert addresses (site settings), then ADMIN_EMAILS. */
export function digestRecipients(stored: { chat_digest_to?: string; alert_emails?: string }, adminEmails: string | undefined): string[] {
  for (const list of [emails(stored.chat_digest_to), emails(stored.alert_emails), emails(adminEmails)]) if (list.length) return list.slice(0, 20);
  return [];
}

/** Nothing to report: no questions and no Ask Emruz questions waiting. */
export const digestIsEmpty = (d: DigestData) => d.questions === 0 && d.asks === 0;

export function digestEmail(d: DigestData, siteUrl: string): { subject: string; text: string } {
  const lines = [
    `The Questions chat, last ${DIGEST_DAYS} days:`,
    '',
    `${d.questions} questions, ${d.answered} answered, ${d.unanswered} not answered.`,
    `${d.ratedUp} rated helpful, ${d.ratedDown} not helpful.`,
    `${d.leads} confirmed leads and call requests.`,
  ];
  if (d.asks) lines.push(`${d.asks} Ask Emruz question${d.asks === 1 ? '' : 's'} waiting: ${siteUrl}/admin/ask`);
  if (d.lowRated) lines.push(`${d.lowRated} knowledge base entr${d.lowRated === 1 ? 'y is' : 'ies are'} rated mostly not helpful.`);
  if (d.top.length) {
    lines.push('', 'Most asked without an answer:');
    for (const t of d.top) lines.push(`  ${t.count} x ${t.question.replace(/\s+/g, ' ').slice(0, 200)}`);
  }
  lines.push('', `Review and answer them: ${siteUrl}/admin/faq/review`);
  const subject = `Chat review: ${d.unanswered} unanswered of ${d.questions}${d.asks ? `, ${d.asks} Ask Emruz` : ''}`;
  return { subject, text: lines.join('\n') };
}

/** A customer organization's weekly digest (#102), to its owners. */
export function orgDigestEmail(org: { key: string; name: string }, d: Omit<DigestData, 'asks'>, siteUrl: string): { subject: string; text: string } {
  const lines = [
    `The chat on ${org.name}'s sites, last ${DIGEST_DAYS} days:`,
    '',
    `${d.questions} questions, ${d.answered} answered, ${d.unanswered} not answered.`,
    `${d.ratedUp} rated helpful, ${d.ratedDown} not helpful.`,
    `${d.leads} confirmed leads and call requests.`,
  ];
  if (d.lowRated) lines.push(`${d.lowRated} entr${d.lowRated === 1 ? 'y is' : 'ies are'} rated mostly not helpful.`);
  if (d.top.length) {
    lines.push('', 'Most asked without an answer:');
    for (const t of d.top) lines.push(`  ${t.count} x ${t.question.replace(/\s+/g, ' ').slice(0, 200)}`);
  }
  lines.push('', `Review them, and add the wording to the right entry: ${siteUrl}/chat-admin/${org.key}/review`);
  return { subject: `${org.name} chat: ${d.unanswered} unanswered of ${d.questions}`, text: lines.join('\n') };
}
