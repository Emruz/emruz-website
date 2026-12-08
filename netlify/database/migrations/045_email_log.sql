-- Email log (#149): one row per email the site tries to send, so /admin/email shows what uses the
-- daily quota and repeat confirmations to the same address can be skipped. The address is kept only
-- as a SHA-256 hash. New table only, so the previous deploy is unaffected.
create table if not exists email_log (
  id bigserial primary key,
  kind text not null check (length(kind) <= 40),
  to_hash text not null,
  status text not null check (status in ('sent', 'failed', 'held', 'duplicate')),
  created_at timestamptz not null default now()
);
create index if not exists email_log_created_idx on email_log (created_at);
create index if not exists email_log_recent_idx on email_log (kind, to_hash, created_at);
