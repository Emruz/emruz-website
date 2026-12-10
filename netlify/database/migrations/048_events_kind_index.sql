-- Index events by kind and time (#167). Admin pages filter events by kind over a time range (bot check failures on
-- /admin/email, support_dates_set on the Motiv support page); the only index was (subscription_id, at), so those
-- queries scanned the whole table. A new index only, so the previous deploy runs unchanged.
create index if not exists events_kind_at_idx on events (kind, at desc);
