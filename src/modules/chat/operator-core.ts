// Chat operator (#105): checks for what Emruz admins type in, and who can be suspended. Pure, so tests load it directly.
import { checkKey } from './settings-core';

export const OPERATOR_DAYS = 30;
/** The kinds of audit record the operator page shows as its own history. */
export const OPERATOR_EVENTS = ['chat_org_created', 'chat_org_suspended', 'chat_org_resumed'] as const;
export const SUSPENDED_NOTICE =
  'This organization is suspended, so its chat is off on every site and nothing here can be changed. Contact Emruz to turn it back on.';

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

type Check<T> = { ok: true; value: T } | { ok: false; error: string };

export interface NewOrg {
  key: string;
  name: string;
  owner: string;
}

/** A new customer organization and the email of its first owner. */
export function checkNewOrg(input: { key: string; name: string; owner: string }): Check<NewOrg> {
  const key = checkKey(input.key.toLowerCase(), 'organization');
  if (!key.ok) return key;
  const name = input.name.trim();
  if (name.length < 1 || name.length > 80) return { ok: false, error: 'Enter a name, up to 80 characters.' };
  // It goes in email subjects and bodies
  if (/[\u0000-\u001f\u007f]/.test(name)) return { ok: false, error: 'The name can only be one line of text.' };
  const owner = input.owner.trim().toLowerCase();
  if (!EMAIL.test(owner) || owner.length > 254) return { ok: false, error: "Enter the first owner's email address." };
  return { ok: true, value: { key: key.value, name, owner } };
}

/** Emruz's own organization (the host) is never suspended. */
export function canSuspend(org: { kind: string }): boolean {
  return org.kind === 'customer';
}
