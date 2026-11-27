-- Chat bot review (#97): questions an admin has dealt with, hidden from the review page.
-- Additive only, so the previous deploy still runs on this schema.
create table if not exists chat_review_done (
  question_norm  text primary key check (length(question_norm) between 1 and 300),
  faq_key        text,
  done_by        text not null,
  done_at        timestamptz not null default now()
);
create index if not exists chat_logs_review_idx on chat_logs (answer_kind, at);
