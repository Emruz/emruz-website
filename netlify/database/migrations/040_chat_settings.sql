-- Chat settings (#103): a customer's own privacy page for their chat, and the words on each bot's
-- chat button. Optional columns only, so the previous deploy still runs and nothing looks different.
alter table chat_sites add column if not exists privacy_url text
  check (privacy_url is null or (privacy_url ~ '^https://[^\s<>"]+$' and length(privacy_url) <= 300));
alter table chat_bots add column if not exists launcher text
  check (launcher is null or length(launcher) between 1 and 30);
