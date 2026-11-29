-- Chat bot logging (#94): each question asked, how it was answered, and what the visitor did next.
-- Additive only, so the previous deploy still runs on this schema.

-- account_id when the visitor was signed in; lead_email once they leave an email (#96);
-- session_id (random, per browser) only with improvement consent. Otherwise unlinked.
-- Purged after 13 months by purge-deleted.
create table if not exists chat_logs (
  id           uuid primary key default gen_random_uuid(),
  at           timestamptz not null default now(),
  question     text not null check (length(question) between 1 and 300),
  answer_kind  text not null check (answer_kind in ('faq', 'page', 'none')),
  faq_key      text,
  page_path    text,
  confidence   real not null default 0 check (confidence between 0 and 1),
  signed_in    boolean not null default false,
  account_id   uuid references accounts(id) on delete set null,
  lead_email   text,
  session_id   text check (session_id ~ '^[A-Za-z0-9_-]{16,64}$'),
  rating       smallint check (rating in (-1, 1)),
  rated_at     timestamptz
);
create index if not exists chat_logs_at_idx on chat_logs (at);
create index if not exists chat_logs_faq_idx on chat_logs (faq_key, at);
create index if not exists chat_logs_account_idx on chat_logs (account_id) where account_id is not null;
create index if not exists chat_logs_session_idx on chat_logs (session_id) where session_id is not null;
create index if not exists chat_logs_lead_idx on chat_logs (lower(lead_email)) where lead_email is not null;

-- Clicks on links in an answer, and actions offered and accepted (#95).
create table if not exists chat_events (
  id      uuid primary key default gen_random_uuid(),
  log_id  uuid not null references chat_logs(id) on delete cascade,
  at      timestamptz not null default now(),
  kind    text not null check (kind in ('click', 'action_offered', 'action_accepted')),
  target  text not null check (length(target) between 1 and 200)
);
create index if not exists chat_events_log_idx on chat_events (log_id);
create index if not exists chat_events_kind_idx on chat_events (kind, at);
