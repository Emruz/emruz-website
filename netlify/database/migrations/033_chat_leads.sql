-- Chat bot leads and call requests (#96). Additive only, so the previous deploy still runs on this schema.

-- A visitor's details left in the chat, confirmed by an emailed link before anyone is notified.
-- Routed by topic to the sales or support address in site settings. Unconfirmed rows are
-- deleted after 7 days; the rest after 13 months (purge-deleted).
create table if not exists chat_leads (
  id                  uuid primary key default gen_random_uuid(),
  kind                text not null check (kind in ('lead', 'call')),
  name                text not null check (length(name) between 1 and 120),
  email               text not null check (length(email) between 3 and 254),
  company             text check (length(company) <= 160),
  topic               text not null check (topic ~ '^[a-z]{1,20}$'),
  time_zone           text check (length(time_zone) <= 64),
  slots               jsonb not null default '[]',
  note                text check (length(note) <= 1000),
  status              text not null default 'unconfirmed' check (status in ('unconfirmed', 'confirmed')),
  confirm_token_hash  text unique,
  confirmed_at        timestamptz,
  routed_to           text,
  notified_at         timestamptz,
  log_id              uuid references chat_logs(id) on delete set null,
  account_id          uuid references accounts(id) on delete set null,
  session_id          text,
  ip                  text,
  created_at          timestamptz not null default now()
);
create index if not exists chat_leads_status_idx on chat_leads (status, created_at);
create index if not exists chat_leads_email_idx on chat_leads (lower(email));
