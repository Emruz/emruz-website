-- Product launches (#114): waiting lists for any product, a founder's offer reserved with a saved
-- card and charged at release, a free command-line beta with its own licences, and updates sent
-- to each group. New tables and optional columns only, so the previous deploy still runs.

-- Products that take waiting-list sign-ups. A new product is a row added in admin, not code.
create table if not exists waitlist_products (
  key         text primary key check (key ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  name        text not null check (length(name) between 1 and 80),
  active      boolean not null default true,
  beta_places integer check (beta_places is null or beta_places between 0 and 10000),
  created_at  timestamptz not null default now()
);
insert into waitlist_products (key, name, beta_places) values ('motiv-brain', 'Motiv Brain', 50)
  on conflict (key) do nothing;

-- Consent as shown when the person signed up, where they signed up, and optional answers
alter table waitlist add column if not exists consent_text text check (consent_text is null or length(consent_text) <= 500);
alter table waitlist add column if not exists source text check (source is null or source ~ '^/[a-z0-9/_-]{0,99}$');
alter table waitlist add column if not exists ai_tools text check (ai_tools is null or ai_tools in ('coding', 'chat', 'both'));
alter table waitlist add column if not exists beta_use text check (beta_use is null or length(beta_use) <= 500);
alter table waitlist add column if not exists beta_status text check (beta_status is null or beta_status in ('applied', 'approved', 'declined'));
alter table waitlist add column if not exists beta_decided_at timestamptz;
alter table waitlist add column if not exists beta_decided_by text;
create index if not exists waitlist_product_idx on waitlist (product, confirmed_at);

-- One-time sends to a whole list (for example the launch notice), so a second click is refused
create table if not exists waitlist_notices (
  product    text not null,
  kind       text not null check (kind in ('launch')),
  sent_at    timestamptz not null default now(),
  sent_count integer not null default 0,
  sent_by    text,
  primary key (product, kind)
);

-- Updates sent from admin to founders, beta testers and the waiting list
create table if not exists product_updates (
  id         uuid primary key default gen_random_uuid(),
  product    text not null,
  title      text not null check (length(title) between 1 and 150),
  body       text not null check (length(body) between 1 and 20000),
  audiences  text[] not null check (audiences <@ array['founders', 'beta', 'waitlist']::text[] and cardinality(audiences) > 0),
  is_public  boolean not null default false,
  sent_count integer not null default 0,
  sent_by    text,
  sent_at    timestamptz not null default now()
);
create index if not exists product_updates_product_idx on product_updates (product, sent_at desc);

-- The founder's offer and the beta offer for a product. Prices are found in Stripe by lookup key.
create table if not exists product_offers (
  product           text primary key,
  founder_key       text not null,
  founder_cents     integer not null check (founder_cents > 0),
  founder_cap       integer not null check (founder_cap > 0),
  regular_monthly   integer,
  regular_annual    integer,
  regular_lifetime  integer,
  beta_key          text,
  beta_cents        integer check (beta_cents is null or beta_cents > 0),
  beta_window_days  integer not null default 14 check (beta_window_days between 1 and 90),
  is_open           boolean not null default false,
  closed_at         timestamptz,
  closed_by         text,
  charge_at         timestamptz,
  cancelled_at      timestamptz,
  cancelled_by      text,
  launch_sent_at    timestamptz,
  beta_reminded_at  timestamptz
);
insert into product_offers (product, founder_key, founder_cents, founder_cap, regular_monthly, regular_annual, regular_lifetime, beta_key, beta_cents)
  values ('motiv-brain', 'brain_founder_lifetime', 19900, 199, 900, 9900, 29900, 'brain_beta_lifetime', 9900)
  on conflict (product) do nothing;

-- Founder's reservations: the card is saved in Stripe (setup mode) and charged at release
create table if not exists reservations (
  id                  uuid primary key default gen_random_uuid(),
  product             text not null,
  email               text not null,
  account_id          uuid references accounts(id) on delete set null,
  price_cents         integer not null,
  status              text not null check (status in ('reserved', 'cancelled', 'charging', 'payment_due', 'paid', 'released', 'project_cancelled')),
  cancel_token        text not null unique,
  checkout_session    text unique,
  stripe_customer_id  text,
  stripe_payment_method_id text,
  invoice_id          text unique,
  invoice_url         text,
  charging_since      timestamptz,
  payment_due_since   timestamptz,
  charged_at          timestamptz,
  cancelled_at        timestamptz,
  created_at          timestamptz not null default now()
);
create index if not exists reservations_product_idx on reservations (product, status);
create index if not exists reservations_email_idx on reservations (lower(email));

-- Licences for products other than Motiv Pro (Motiv keeps its subscriptions table)
create table if not exists product_licences (
  id                 uuid primary key default gen_random_uuid(),
  product            text not null,
  licence_key        text not null unique,
  email              text not null,
  account_id         uuid references accounts(id) on delete set null,
  kind               text not null check (kind in ('beta', 'lifetime')),
  source             text not null check (source in ('beta', 'founder', 'beta_offer', 'staff')),
  status             text not null default 'active' check (status in ('active', 'expired', 'revoked')),
  expires_at         timestamptz,
  reservation_id     uuid references reservations(id) on delete set null,
  stripe_payment_intent_id text,
  stripe_invoice_id  text,
  checkout_session   text unique,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists product_licences_email_idx on product_licences (lower(email));
create index if not exists product_licences_product_idx on product_licences (product, kind, status);

create table if not exists product_licence_devices (
  licence_id uuid not null references product_licences(id) on delete cascade,
  device_id  text not null check (length(device_id) between 8 and 128),
  name       text check (name is null or length(name) <= 100),
  platform   text check (platform is null or length(platform) <= 40),
  first_seen timestamptz not null default now(),
  last_seen  timestamptz not null default now(),
  primary key (licence_id, device_id)
);
