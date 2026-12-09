-- Launch review fixes (#125). New nullable columns only, so the previous deploy runs unchanged on this schema.

-- Charge attempts (edge-4): after a few failed attempts the reservation moves to payment_due with the error shown in admin
alter table reservations add column if not exists charge_attempts integer not null default 0;
alter table reservations add column if not exists charge_error text;
-- Launch announcement per founder (edge-2): a card is charged only NOTICE_DAYS after its own notice went out
alter table reservations add column if not exists notice_sent_at timestamptz;
-- Announcements already sent before this change went to every founder holding a place
update reservations r set notice_sent_at = o.closed_at
  from product_offers o
  where o.product = r.product and o.closed_at is not null and r.notice_sent_at is null and r.status in ('reserved', 'charging', 'payment_due', 'paid');

-- The announcement text, so failed sends can be resent while the offer is closing (edge-2)
alter table product_offers add column if not exists announce_subject text;
alter table product_offers add column if not exists announce_body text;

-- Beta testers' launch email and reminder per licence (edge-3), so a failed send is retried for those only
alter table product_licences add column if not exists launch_mailed_at timestamptz;
alter table product_licences add column if not exists reminder_mailed_at timestamptz;
update product_licences l set launch_mailed_at = o.launch_sent_at
  from product_offers o where o.product = l.product and o.launch_sent_at is not null and l.kind = 'beta' and l.launch_mailed_at is null;
update product_licences l set reminder_mailed_at = o.beta_reminded_at
  from product_offers o where o.product = l.product and o.beta_reminded_at is not null and l.kind = 'beta' and l.reminder_mailed_at is null;

-- Waiting list launch notice per member (edge-3)
alter table waitlist add column if not exists launch_mailed_at timestamptz;
update waitlist w set launch_mailed_at = n.sent_at
  from waitlist_notices n where n.product = w.product and n.kind = 'launch' and w.launch_mailed_at is null and w.confirmed_at is not null;

-- One licence per reservation (edge-1), so the webhook and the launch job's retry can't both issue one
create unique index if not exists product_licences_reservation_uniq on product_licences (reservation_id) where reservation_id is not null;

-- Changes to a confirmed waiting-list entry wait for the member to confirm them by email (#125, inj-3)
alter table waitlist add column if not exists pending_ai_tools text check (pending_ai_tools is null or pending_ai_tools in ('coding', 'chat', 'both'));
alter table waitlist add column if not exists pending_beta_use text check (pending_beta_use is null or length(pending_beta_use) <= 500);
alter table waitlist add column if not exists pending_beta boolean;
alter table waitlist add column if not exists pending_at timestamptz;

-- Lifetime checkout holds (#125, sens-4): starting a founder lifetime checkout holds a place for 9 minutes,
-- so parallel checkouts can't pass the places. An ended checkout is closed only when a new one needs its place.
create table if not exists lifetime_holds (
  id               uuid primary key default gen_random_uuid(),
  offer            text not null check (offer in ('motiv', 'kits', 'brain_beta')),
  checkout_session text unique,
  expires_at       timestamptz not null,
  completed_at     timestamptz,
  released_at      timestamptz,
  created_at       timestamptz not null default now()
);
create index if not exists lifetime_holds_open_idx on lifetime_holds (offer, expires_at) where completed_at is null and released_at is null;
