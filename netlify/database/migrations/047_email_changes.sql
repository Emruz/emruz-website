-- Email changes approved from the current default address (#157). A new table only, so the previous deploy runs unchanged.
-- Adding an address or making one the default needs an approval link opened from the current default, then a
-- confirmation link opened from the new address. Removing one needs the approval only. Links are stored as hashes.
create table if not exists email_changes (
  id                 uuid primary key default gen_random_uuid(),
  account_id         uuid not null references accounts(id) on delete cascade,
  action             text not null check (action in ('add', 'default', 'remove')),
  email              text not null,
  identity_id        uuid,
  from_email         text not null,
  requested_by       text not null default 'self',
  note               text check (note is null or length(note) <= 500),
  approve_hash       text unique,
  approve_expires_at timestamptz,
  confirm_hash       text unique,
  confirm_expires_at timestamptz,
  cancel_hash        text unique,
  created_at         timestamptz not null default now(),
  approved_at        timestamptz,
  confirmed_at       timestamptz,
  cancelled_at       timestamptz,
  cancel_reason      text check (cancel_reason is null or cancel_reason in ('replaced', 'refused', 'admin', 'stale', 'taken')),
  refused_at         timestamptz
);
create index if not exists email_changes_account_idx on email_changes (account_id, created_at desc);
