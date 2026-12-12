'use server';

import { notFound, redirect } from 'next/navigation';
import { after } from 'next/server';
import { dropPublic, OFFERS, UPDATES } from '@/lib/server/public-names';
import { isUuid } from '@/lib/server/api';
import { approveApplicant, declineApplicant } from '@/lib/server/launch/beta';
import { isAudience, isProductKey, type Audience } from '@/lib/server/launch/core';
import { replaceKey } from '@/lib/server/launch/licences';
import { cancelProject, closeOffer, resendAnnouncement, setOfferOpen } from '@/lib/server/launch/offer';
import { sendUpdate } from '@/lib/server/launch/updates';
import { currentAccount, isAdmin, requireRecentSignIn } from '@/lib/server/session';
import { addWaitlistProduct, notifyLaunch, setWaitlistProductActive, waitlistProduct } from '@/lib/server/waitlist';

/** Product launches admin (#114): waiting lists, founder's offer, beta, updates. */

async function admin(product?: string) {
  const next = `/admin/launch${product ? `?product=${product}` : ''}`;
  const a = await currentAccount();
  if (!a) redirect(`/signin?reauth=1&next=${encodeURIComponent(next)}`);
  if (!isAdmin(a)) notFound();
  requireRecentSignIn(a, next);
  return `admin:${a.email}`;
}

function back(product: string | null, msg: string, error = false): never {
  // Public pages read offers, places and updates from snapshots (#179): refresh them after the response
  after(() => dropPublic(OFFERS, UPDATES));
  redirect(`/admin/launch?${product ? `product=${product}&` : ''}${error ? 'err=1&' : ''}msg=${encodeURIComponent(msg)}`);
}

/** The admin check comes first, before any lookup from the form (#125, inj-4). */
async function productFrom(form: FormData) {
  const key = String(form.get('product') || '');
  const actor = await admin(isProductKey(key) ? key : undefined);
  if (!isProductKey(key)) back(null, 'Choose a product.', true);
  const p = await waitlistProduct(key);
  if (!p) back(null, 'Unknown product.', true);
  return { ...p, actor };
}

const text = (form: FormData, name: string, max: number) => String(form.get(name) || '').trim().slice(0, max);

export async function saveProduct(form: FormData) {
  const actor = await admin();
  const key = text(form, 'key', 40).toLowerCase();
  const name = text(form, 'name', 80);
  const places = text(form, 'beta_places', 5);
  if (!isProductKey(key)) back(null, 'Key: lowercase letters, numbers and dashes, for example motiv-brain.', true);
  if (!name) back(null, 'Enter a name.', true);
  if (places && !/^\d{1,4}$/.test(places)) back(null, 'Beta places: a whole number, or empty for no beta.', true);
  await addWaitlistProduct(key, name, places ? Number(places) : null, actor);
  back(key, `Saved ${name}. Place the form with product="${key}".`);
}

export async function toggleProduct(form: FormData) {
  const p = await productFrom(form);
  const actor = p.actor;
  await setWaitlistProductActive(p.key, !p.active, actor);
  back(p.key, p.active ? 'Sign-ups paused.' : 'Sign-ups open.');
}

export async function notifyList(form: FormData) {
  const p = await productFrom(form);
  const actor = p.actor;
  const subject = text(form, 'subject', 150);
  const body = text(form, 'body', 20000);
  if (!subject || !body) back(p.key, 'Enter a subject and a message.', true);
  if (form.get('confirm') !== 'yes') back(p.key, 'Tick the box to confirm. The launch notice can only be sent once.', true);
  const r = await notifyLaunch(p.key, subject, body, actor);
  if (!r.ok) back(p.key, r.reason === 'already_sent' ? 'The launch notice was already sent.' : 'Unknown product.', true);
  if (r.failed) back(p.key, `Launch notice sent to ${r.sent} people; ${r.failed} failed. Send again to retry those only.`, true);
  back(p.key, `Launch notice sent to ${r.sent} people.`);
}

export async function switchOffer(form: FormData) {
  const p = await productFrom(form);
  const actor = p.actor;
  const open = form.get('open') === 'true';
  const err = await setOfferOpen(p.key, open, actor);
  if (err) back(p.key, err, true);
  back(p.key, open ? "Founder's offer is open." : "Founder's offer is hidden.");
}

export async function closeFounderOffer(form: FormData) {
  const p = await productFrom(form);
  const actor = p.actor;
  const subject = text(form, 'subject', 150);
  const body = text(form, 'body', 20000);
  if (!subject || !body) back(p.key, 'Enter a subject and a message.', true);
  if (form.get('confirm') !== 'yes') back(p.key, 'Tick the box to confirm the release build is ready.', true);
  const r = await closeOffer(p.key, subject, body, actor);
  if (!r.ok) back(p.key, r.error, true);
  if (r.unsent) back(p.key, `Offer closed. The announcement went to ${r.sent} founders; ${r.unsent} still need it. Resend it: each card is charged 7 days after its founder's announcement.`, true);
  back(p.key, `Offer closed. The launch announcement went to ${r.sent} founders; cards are charged in 7 days.`);
}

export async function resendFounderAnnouncement(form: FormData) {
  const p = await productFrom(form);
  const r = await resendAnnouncement(p.key, p.actor);
  if (!r.ok) back(p.key, r.error, true);
  if (r.unsent) back(p.key, `Announcement sent to ${r.sent} more founders; ${r.unsent} still need it.`, true);
  back(p.key, `Announcement sent to ${r.sent} more founders. Their cards are charged 7 days from today.`);
}

export async function cancelWholeProject(form: FormData) {
  const p = await productFrom(form);
  const actor = p.actor;
  if (text(form, 'confirm', 40) !== `cancel ${p.key}`) back(p.key, `Type "cancel ${p.key}" to confirm.`, true);
  const r = await cancelProject(p.key, actor);
  if (!r.ok) back(p.key, r.error, true);
  if (r.left) back(p.key, `Project cancelled. ${r.removed} saved cards removed; ${r.left} still to remove. Run Project cancelled again to finish.`, true);
  back(p.key, 'Project cancelled. Every reservation is cancelled and every saved card removed.');
}

export async function decideApplicant(form: FormData) {
  const p = await productFrom(form);
  const actor = p.actor;
  const id = String(form.get('id') || '');
  if (!isUuid(id)) back(p.key, 'Unknown applicant.', true);
  const err = form.get('decision') === 'approve' ? await approveApplicant(p.key, id, actor) : await declineApplicant(p.key, id, actor);
  if (err) back(p.key, err, true);
  back(p.key, form.get('decision') === 'approve' ? 'Approved. The beta licence is on its way by email.' : 'Declined. They stay on the waiting list.');
}

export async function postUpdate(form: FormData) {
  const p = await productFrom(form);
  const actor = p.actor;
  const title = text(form, 'title', 150);
  const body = text(form, 'body', 20000);
  const audiences = form.getAll('audiences').filter(isAudience) as Audience[];
  if (!title || !body) back(p.key, 'Enter a title and a message.', true);
  if (!audiences.length) back(p.key, 'Choose who gets the update.', true);
  const r = await sendUpdate(p.key, { title, body, audiences, isPublic: form.get('public') === 'yes' }, actor);
  back(p.key, `Update sent to ${r.sent} of ${r.recipients} people.`);
}

export async function newLicenceKey(form: FormData) {
  const p = await productFrom(form);
  const actor = p.actor;
  const id = String(form.get('id') || '');
  if (!isUuid(id)) back(p.key, 'Unknown licence.', true);
  const err = await replaceKey(id, p.name, actor);
  if (err) back(p.key, err, true);
  back(p.key, 'A new key was emailed. The old key no longer works and its computers were removed.');
}
