// Site settings (#74): the business settings staff change on /admin/settings, each with a
// default when unset. Pure functions; tests load this file directly.
import 'server-only';
import type { FounderOffer, FounderTerms } from './founder-core';

/** Founder lifetime defaults (#138), set by the owner on 2026-12-06. Same as FOUNDER_PLACES and FOUNDER_UNTIL in founder-core. */
const FOUNDER_PLACES = 152;
const FOUNDER_UNTIL = '2027-12-21';
const FOUNDER_OFFERS: readonly FounderOffer[] = ['motiv', 'brain', 'brain_beta', 'kits', 'suite'];

export type SettingKind = 'switch' | 'day' | 'number' | 'email' | 'emails' | 'release' | 'version';

export interface SettingDef {
  key: string;
  /** The Netlify environment variable this replaced; none for settings added since (#96). */
  env?: string;
  group: 'Emruz kits' | 'Motiv' | 'Emruz Suite' | 'Founder lifetimes' | 'Stripe' | 'Email' | 'Knowledge base' | 'Sign-in';
  label: string;
  help: string;
  kind: SettingKind;
  /** Stored form of the default; null means "not set" (described by `unsetText`). */
  fallback: string | null;
  unsetText?: string;
  min?: number;
  max?: number;
}

export const SETTINGS: readonly SettingDef[] = [
  { key: 'kits_sales_open', env: 'KITS_SALES_OPEN', group: 'Emruz kits', label: 'Kits sales open', help: 'Shows buy buttons on /kits.', kind: 'switch', fallback: 'false' },
  { key: 'skills_ref', env: 'SKILLS_REF', group: 'Emruz kits', label: 'Hold kits at release', help: 'Serve this release instead of the newest, for example to back out a bad release. Clear it to follow releases again.', kind: 'release', fallback: null, unsetText: 'Not held (newest release)' },
  { key: 'motiv_sales_open', env: 'MOTIV_SALES_OPEN', group: 'Motiv', label: 'Motiv sales open', help: 'Shows Get Pro buttons on /motiv.', kind: 'switch', fallback: 'false' },
  { key: 'motiv_windows_signed', group: 'Motiv', label: 'Windows installer signed', help: 'Off shows the SmartScreen note on /motiv/download. Turn on once the Windows build is code-signed.', kind: 'switch', fallback: 'false' },
  { key: 'motiv_default_seats', env: 'MOTIV_DEFAULT_SEATS', group: 'Motiv', label: 'Computers per new licence', help: 'Seats on each new Motiv Pro subscription.', kind: 'number', fallback: '2', min: 1, max: 50 },
  { key: 'motiv_lease_days', env: 'MOTIV_LEASE_DAYS', group: 'Motiv', label: 'Lease length (days)', help: 'How long a monthly or annual lease lasts between check-ins, and how long Pro works offline.', kind: 'number', fallback: '30', min: 1, max: 60 },
  { key: 'motiv_past_due_grace_days', env: 'MOTIV_PAST_DUE_GRACE_DAYS', group: 'Motiv', label: 'Past-due grace (days)', help: 'Days Pro keeps working after a failed payment or the end of the paid period.', kind: 'number', fallback: '7', min: 0, max: 30 },
  { key: 'motiv_min_version', group: 'Motiv', label: 'Minimum Motiv version', help: 'Sent with each update as min_version. Overrides the min_version in the release\'s latest.json. Empty uses the file\'s value.', kind: 'version', fallback: null, unsetText: 'Not set (latest.json value)' },
  { key: 'suite_sales_open', group: 'Emruz Suite', label: 'Emruz Suite monthly and yearly on sale', help: 'Shows the monthly and yearly Subscribe buttons on /suite. Turn on at Motiv Brain\'s release. The founder lifetime is opened on /admin/launch.', kind: 'switch', fallback: 'false' },
  // Founder lifetimes (#138): places and last day per offer. Sales stop at whichever comes first.
  { key: 'motiv_lifetime_places', group: 'Founder lifetimes', label: 'Motiv Pro lifetime places', help: 'Most Motiv Pro lifetimes sold. Lifetimes bought before #138 count.', kind: 'number', fallback: String(FOUNDER_PLACES), min: 1, max: 9999 },
  { key: 'motiv_lifetime_until', group: 'Founder lifetimes', label: 'Motiv Pro lifetime last day', help: 'Last day the Motiv Pro lifetime is sold (UTC). A past day ends it now.', kind: 'day', fallback: FOUNDER_UNTIL },
  { key: 'brain_lifetime_places', group: 'Founder lifetimes', label: 'Motiv Brain founder places', help: 'Most Motiv Brain reservations held at once.', kind: 'number', fallback: String(FOUNDER_PLACES), min: 1, max: 9999 },
  { key: 'brain_lifetime_until', group: 'Founder lifetimes', label: 'Motiv Brain founder last day', help: 'Last day to reserve a Motiv Brain founder place (UTC). A past day ends it now.', kind: 'day', fallback: FOUNDER_UNTIL },
  { key: 'brain_beta_lifetime_places', group: 'Founder lifetimes', label: 'Motiv Brain beta tester lifetime places', help: 'Most beta tester lifetimes sold. Refunded ones count.', kind: 'number', fallback: String(FOUNDER_PLACES), min: 1, max: 9999 },
  { key: 'brain_beta_lifetime_until', group: 'Founder lifetimes', label: 'Motiv Brain beta tester lifetime last day', help: 'Last day a beta tester can buy the lifetime (UTC), even if the beta window runs longer. A past day ends it now.', kind: 'day', fallback: FOUNDER_UNTIL },
  { key: 'kits_lifetime_places', group: 'Founder lifetimes', label: 'Kits lifetime places', help: 'Most kits lifetimes (Kit Pass) sold. Refunded ones count.', kind: 'number', fallback: String(FOUNDER_PLACES), min: 1, max: 9999 },
  { key: 'kits_lifetime_until', env: 'KITS_LIFETIME_UNTIL', group: 'Founder lifetimes', label: 'Kits lifetime last day', help: 'Last day the kits lifetime is sold (UTC). A past day ends it now.', kind: 'day', fallback: FOUNDER_UNTIL },
  { key: 'kits_lifetime_apps', group: 'Founder lifetimes', label: 'Kits lifetime connected apps', help: 'Most apps a kits lifetime holder can have connected at once (one person per lifetime). A new connection past this is refused until one is disconnected.', kind: 'number', fallback: '3', min: 1, max: 20 },
  { key: 'suite_lifetime_places', group: 'Founder lifetimes', label: 'Emruz Suite founder places', help: 'Most Emruz Suite founder reservations held at once.', kind: 'number', fallback: String(FOUNDER_PLACES), min: 1, max: 9999 },
  { key: 'suite_lifetime_until', group: 'Founder lifetimes', label: 'Emruz Suite founder last day', help: 'Last day to reserve an Emruz Suite founder place (UTC). A past day ends it now.', kind: 'day', fallback: FOUNDER_UNTIL },
  { key: 'stripe_automatic_tax', env: 'STRIPE_AUTOMATIC_TAX', group: 'Stripe', label: 'Sales tax at checkout', help: 'Stripe Tax on Motiv and kits checkouts. Off only for a sandbox, where Stripe Tax cannot be turned on.', kind: 'switch', fallback: 'true' },
  { key: 'contact_to', env: 'CONTACT_TO', group: 'Email', label: 'Contact form to', help: 'Where contact form messages are sent.', kind: 'email', fallback: 'info@emruz.com' },
  { key: 'assessment_notify_to', env: 'ASSESSMENT_NOTIFY_TO', group: 'Email', label: 'Assessment notices to', help: 'Where new assessment notices are sent.', kind: 'email', fallback: 'sales@emruz.com' },
  { key: 'alert_emails', env: 'ALERT_EMAILS', group: 'Email', label: 'Security alerts to', help: 'Comma-separated addresses for security alerts.', kind: 'emails', fallback: null, unsetText: 'Not set (admins)' },
  { key: 'email_reply_to', env: 'EMAIL_REPLY_TO', group: 'Email', label: 'Reply-to address', help: 'Reply-to on email the site sends.', kind: 'email', fallback: 'info@emruz.com' },
  { key: 'sales_to', group: 'Email', label: 'Sales leads to', help: 'Where chat leads about services and call requests are sent.', kind: 'email', fallback: 'sales@emruz.com' },
  { key: 'support_to', group: 'Email', label: 'Support requests to', help: 'Where chat requests about Motiv and kits support are sent.', kind: 'email', fallback: 'support@emruz.com' },
  { key: 'kb_hold', group: 'Knowledge base', label: 'Hold the knowledge base at release', help: 'Serve this emruz-kb release to the chat and the apps instead of the newest, for example to back out a bad one. Clear it to follow releases again.', kind: 'release', fallback: null, unsetText: 'Not held (newest release)' },
  { key: 'email_daily_budget', group: 'Email', label: 'Daily email budget', help: "Once this many emails have gone out today (UTC day, as Resend counts), newsletter and waiting list confirmations and assessment notices are not sent for the rest of the day. Sign-in links, receipts, licences, chat emails and security alerts still go. Resend's free plan stops at 100 a day.", kind: 'number', fallback: '80', min: 0, max: 9999 },
  { key: 'idle_sign_out_minutes', group: 'Sign-in', label: 'Idle sign-out (minutes)', help: 'Admin, workbench and partner pages sign out after this many minutes with no typing, clicking or scrolling in any open tab, and keep unsaved changes for after sign-in. Applies to each page from its next load. Admin sessions also end after 2 hours with no requests to the site.', kind: 'number', fallback: '30', min: 5, max: 480 },
  { key: 'chat_digest_to', group: 'Email', label: 'Chat digest to', help: 'Comma-separated addresses for the weekly chat review digest.', kind: 'emails', fallback: null, unsetText: 'Not set (security alert addresses, or admins)' },
];

/** Kept with the site settings but changed on /admin/kits (#71). */
export const KITS_LAUNCH_DATE = 'kits_launch_date';

export const settingDef = (key: unknown): SettingDef | undefined => SETTINGS.find((s) => s.key === key);

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
/** Kits release tags: vYY.MM.N, or vYYYY.MM.N for releases before emruz-kits #116 (#185). */
const REF = /^v(\d{2}|\d{4})\.(\d{1,2})\.(\d{1,4})$/;
const SEMVER = /^(\d{1,6})\.(\d{1,6})\.(\d{1,6})$/;
const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;
const MAX_EMAILS = 20;
/** site_settings.value limit (migration 027). */
const MAX_VALUE = 1000;

export function isDay(v: unknown): v is string {
  if (typeof v !== 'string' || !DAY.test(v)) return false;
  const t = Date.parse(`${v}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === v;
}
export const isEmail = (v: string) => v.length <= 254 && EMAIL.test(v);

export type Checked = { ok: true; value: string | null } | { ok: false; error: string };

/**
 * Check a value from the form and return the stored form. Empty means unset (the default).
 * Release tags are also checked against GitHub by the caller.
 */
export function checkSetting(def: SettingDef, raw: unknown): Checked {
  const v = typeof raw === 'string' ? raw.trim() : '';
  if (!v) return { ok: true, value: null };
  const bad = (error: string): Checked => ({ ok: false, error: `${def.label}: ${error}` });
  switch (def.kind) {
    case 'switch':
      return v === 'true' || v === 'false' ? { ok: true, value: v } : bad('choose on or off.');
    case 'day':
      return isDay(v) ? { ok: true, value: v } : bad('enter a day as YYYY-MM-DD, for example 2027-12-31.');
    case 'number': {
      const n = Number(v);
      if (!/^\d{1,4}$/.test(v) || n < def.min! || n > def.max!) return bad(`enter a whole number from ${def.min} to ${def.max}.`);
      return { ok: true, value: String(n) };
    }
    case 'email':
      return isEmail(v.toLowerCase()) ? { ok: true, value: v.toLowerCase() } : bad('enter one email address.');
    case 'emails': {
      const list = [...new Set(v.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean))];
      if (!list.length) return { ok: true, value: null };
      if (list.length > MAX_EMAILS) return bad(`at most ${MAX_EMAILS} addresses.`);
      const wrong = list.find((e) => !isEmail(e));
      if (wrong) return bad(`"${wrong.slice(0, 60)}" is not an email address.`);
      const value = list.join(', ');
      return value.length <= MAX_VALUE ? { ok: true, value } : bad(`the list is too long (${MAX_VALUE} characters at most).`);
    }
    case 'release':
      return REF.test(v) ? { ok: true, value: v } : bad(`enter a release tag like ${def.key === 'kb_hold' ? 'v2026.12.1' : 'v26.12.9'}.`);
    case 'version': {
      const m = SEMVER.exec(v.replace(/^v/, ''));
      return m ? { ok: true, value: `${Number(m[1])}.${Number(m[2])}.${Number(m[3])}` } : bad('enter a version like 0.38.0.');
    }
  }
}

export interface SiteSettings {
  kitsSalesOpen: boolean;
  /** Places and last day of each founder lifetime (#138). */
  founder: Record<FounderOffer, FounderTerms>;
  /** Most connected apps for an account holding the kits lifetime (#164). */
  kitsLifetimeApps: number;
  skillsRef: string | null;
  motivSalesOpen: boolean;
  /** Emruz Suite monthly and yearly checkouts (#140); off until Motiv Brain is released. */
  suiteSalesOpen: boolean;
  /** Off: /motiv/download explains the SmartScreen warning (#116). */
  motivWindowsSigned: boolean;
  motivDefaultSeats: number;
  motivLeaseDays: number;
  motivPastDueGraceDays: number;
  /** Sent with each update as min_version when set; otherwise latest.json's value (#166). */
  motivMinVersion: string | null;
  stripeAutomaticTax: boolean;
  contactTo: string;
  assessmentNotifyTo: string;
  /** Empty means send to ADMIN_EMAILS. */
  alertEmails: string[];
  emailReplyTo: string;
  /** Chat leads about services, and call requests (#96). */
  salesTo: string;
  /** Chat requests about Motiv and kits support (#96). */
  supportTo: string;
  /** Low-priority email stops once today's sends reach this (#149). */
  emailDailyBudget: number;
  /** Weekly chat review digest (#97). Empty means the security alert addresses, or admins. */
  chatDigestTo: string[];
  /** Knowledge base release to serve instead of the newest (#98). */
  kbHold: string | null;
  /** Admin, workbench and partner tabs sign out after this many idle minutes (#177). */
  idleSignOutMinutes: number;
  kitsLaunchDate: string | null;
}

export type SettingSource = 'saved' | 'netlify' | 'default' | 'cleared';

/**
 * The value in effect for one setting and where it comes from. A stored row wins: an empty
 * row is an explicit clear (the default), stored while the Netlify variable is still set so
 * the variable no longer applies. With no row, the Netlify variable the setting replaced is
 * used if it is set and passes the check (so values carry over until saved on
 * /admin/settings), then the default. A stored value that no longer passes its check falls
 * back to the default.
 */
export function effectiveSetting(
  def: SettingDef,
  stored: Record<string, string | undefined>,
  env: Record<string, string | undefined> = process.env,
): { value: string | null; source: SettingSource } {
  const raw = Object.hasOwn(stored, def.key) ? stored[def.key] : undefined;
  if (raw === undefined) {
    const fromEnv = def.env ? env[def.env]?.trim() : undefined;
    if (fromEnv) {
      const c = checkSetting(def, fromEnv);
      if (c.ok && c.value !== null) return { value: c.value, source: 'netlify' };
    }
    return { value: def.fallback, source: 'default' };
  }
  if (raw === '') return { value: def.fallback, source: 'cleared' };
  const c = checkSetting(def, raw);
  return c.ok && c.value !== null ? { value: c.value, source: 'saved' } : { value: def.fallback, source: 'default' };
}

/**
 * The stored form of a value saved from /admin/settings. Default or blank is kept as an
 * empty row while the Netlify variable is still set, so clearing works as the page shows;
 * otherwise the row is removed (null).
 */
export function storedForm(def: SettingDef, value: string | null, env: Record<string, string | undefined> = process.env): string | null {
  if (value !== null) return value;
  return def.env && env[def.env]?.trim() ? '' : null;
}

/** Typed settings from stored rows; see effectiveSetting. */
export function resolveSettings(
  stored: Record<string, string | undefined>,
  env: Record<string, string | undefined> = process.env,
): SiteSettings {
  const get = (key: string): string | null => effectiveSetting(settingDef(key)!, stored, env).value;
  const num = (key: string) => Number(get(key));
  const launch = Object.hasOwn(stored, KITS_LAUNCH_DATE) ? stored[KITS_LAUNCH_DATE] : undefined;
  return {
    kitsSalesOpen: get('kits_sales_open') === 'true',
    founder: Object.fromEntries(FOUNDER_OFFERS.map((o) => [o, { places: num(`${o}_lifetime_places`), until: get(`${o}_lifetime_until`)! }])) as Record<FounderOffer, FounderTerms>,
    kitsLifetimeApps: num('kits_lifetime_apps'),
    skillsRef: get('skills_ref'),
    motivSalesOpen: get('motiv_sales_open') === 'true',
    suiteSalesOpen: get('suite_sales_open') === 'true',
    motivWindowsSigned: get('motiv_windows_signed') === 'true',
    motivDefaultSeats: num('motiv_default_seats'),
    motivLeaseDays: num('motiv_lease_days'),
    motivPastDueGraceDays: num('motiv_past_due_grace_days'),
    motivMinVersion: get('motiv_min_version'),
    stripeAutomaticTax: get('stripe_automatic_tax') !== 'false',
    contactTo: get('contact_to')!,
    assessmentNotifyTo: get('assessment_notify_to')!,
    alertEmails: (get('alert_emails') ?? '').split(',').map((e) => e.trim()).filter(Boolean),
    emailReplyTo: get('email_reply_to')!,
    salesTo: get('sales_to')!,
    supportTo: get('support_to')!,
    kbHold: get('kb_hold'),
    emailDailyBudget: num('email_daily_budget'),
    idleSignOutMinutes: num('idle_sign_out_minutes'),
    chatDigestTo: (get('chat_digest_to') ?? '').split(',').map((e) => e.trim()).filter(Boolean),
    kitsLaunchDate: isDay(launch) ? launch : null,
  };
}

/** How a value reads on /admin/settings. */
export function displayValue(def: SettingDef, value: string | null): string {
  if (value === null) return def.unsetText ?? 'Not set';
  if (def.kind === 'switch') return value === 'true' ? 'On' : 'Off';
  return value;
}
