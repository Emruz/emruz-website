import 'server-only';
import { SITE_URL } from '../config';
import { linkValid, signedQuery, type LinkPurpose } from './core';

/** LINK_SIGNING_SECRET: signs confirm, leave and cancel links (#114), so none are stored. */
function secret(): string {
  const s = process.env.LINK_SIGNING_SECRET;
  if (!s || s.length < 32) throw new Error('LINK_SIGNING_SECRET is not set (32 characters or more)');
  return s;
}

const PATH: Record<LinkPurpose, string> = {
  'waitlist-confirm': '/waitlist/confirm',
  'waitlist-leave': '/waitlist/leave',
  'waitlist-update': '/waitlist/update',
  'reservation-cancel': '/reserve/cancel',
};

export const signedLink = (purpose: LinkPurpose, id: string, t?: string) => `${SITE_URL}${PATH[purpose]}?${signedQuery(secret(), purpose, id, t)}`;
export const checkLink = (purpose: LinkPurpose, id: unknown, sig: unknown, t?: unknown): id is string => linkValid(secret(), purpose, id, sig, t);
