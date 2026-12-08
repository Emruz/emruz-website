// Email kinds, priority and the daily budget (#149). Pure functions; tests load this file directly.
import 'server-only';
import { createHmac } from 'node:crypto';

export type EmailKind =
  | 'signin'
  | 'account'
  | 'purchase'
  | 'licence'
  | 'contact'
  | 'assessment'
  | 'workbench'
  | 'invite'
  | 'newsletter-confirm'
  | 'waitlist-confirm'
  | 'chat'
  | 'alert'
  | 'notice'
  | 'batch'
  | 'other';

/**
 * Held once the day's sends reach the budget, so sign-in links, receipts and licences still go out.
 * Alerts are here too: during a bot flood they would only add to it.
 */
export const LOW_PRIORITY: ReadonlySet<EmailKind> = new Set(['newsletter-confirm', 'waitlist-confirm', 'chat', 'alert', 'notice']);

/** Days a newsletter or waiting list confirmation isn't sent again to the same address. */
export const CONFIRM_RESEND_DAYS = 7;

/** Keyed hash of an address (HMAC-SHA-256), so the log can't be matched against a list of addresses without the key. */
export const recipientHash = (to: string, key: string) => createHmac('sha256', key).update(to.trim().toLowerCase()).digest('hex');

export type EmailDecision = 'send' | 'held' | 'duplicate';

/** Whether to send, given today's sends so far (UTC day, as Resend counts) and the budget. */
export function decide(kind: EmailKind, sentToday: number, budget: number, sentRecently: boolean): EmailDecision {
  if (sentRecently) return 'duplicate';
  if (LOW_PRIORITY.has(kind) && sentToday >= budget) return 'held';
  return 'send';
}
