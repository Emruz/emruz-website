-- Knowledge base (#98): versions published from Emruz/emruz-kb, their searchable entries, Ask Emruz
-- questions from the apps, and the version each chat answer came from.
-- Additive only, so the previous deploy still runs on this schema.

-- One row per published release (vYYYY.MM.N), plus one 'draft' row for the drafts branch, which
-- admins can try before publishing. payload is the bundle JSON exactly as signed; drafts are not signed.
create table if not exists kb_versions (
  version       text primary key check (version ~ '^v\d{4}\.\d{1,2}\.\d{1,4}$' or version = 'draft'),
  commit_sha    text not null check (commit_sha ~ '^[0-9a-f]{40}$'),
  published_at  timestamptz,
  ingested_at   timestamptz not null default now(),
  entries       integer not null default 0,
  payload       text not null,
  sha256        text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  kid           text,
  signature     text,
  synonyms      jsonb not null default '[]',
  problems      jsonb not null default '[]',
  check ((version = 'draft') = (signature is null))
);
create index if not exists kb_versions_published_idx on kb_versions (published_at desc) where published_at is not null;

create table if not exists kb_entries (
  version      text not null references kb_versions(version) on delete cascade,
  key          text not null check (key ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  question     text not null,
  answer       text not null,
  audience     text[] not null,
  source_path  text,
  tags         text[] not null default '{}',
  actions      text[] not null default '{}',
  products     text[] not null default '{website}',
  featured     boolean not null default false,
  sort         integer not null default 100,
  search       tsvector,
  primary key (version, key)
);
create index if not exists kb_entries_search_idx on kb_entries using gin (search);

create or replace function kb_entries_search_update() returns trigger language plpgsql as $$
begin
  new.search :=
    setweight(to_tsvector('english', coalesce(new.question, '')), 'A') ||
    setweight(to_tsvector('english', array_to_string(new.tags, ' ')), 'B') ||
    setweight(to_tsvector('english', coalesce(new.answer, '')), 'C');
  return new;
end $$;
drop trigger if exists kb_entries_search_trg on kb_entries;
create trigger kb_entries_search_trg before insert or update of question, answer, tags on kb_entries
  for each row execute function kb_entries_search_update();

-- Ask Emruz: a question a signed-in user chose to send from Motiv, Motiv Brain or the website,
-- with only the details they approved. Deleted after 13 months (purge-deleted).
create table if not exists ask_emruz (
  id           uuid primary key default gen_random_uuid(),
  account_id   uuid not null references accounts(id) on delete cascade,
  app          text not null check (app in ('motiv', 'motiv-brain', 'website')),
  app_version  text check (length(app_version) <= 40),
  kb_version   text check (length(kb_version) <= 20),
  question     text not null check (length(question) between 1 and 2000),
  details      jsonb not null default '{}',
  client_id    text,
  status       text not null default 'new' check (status in ('new', 'answered', 'closed')),
  created_at   timestamptz not null default now(),
  handled_at   timestamptz,
  handled_by   text
);
create index if not exists ask_emruz_status_idx on ask_emruz (status, created_at);
create index if not exists ask_emruz_account_idx on ask_emruz (account_id);

-- Which knowledge base version answered each chat question, to compare versions on the review page.
alter table chat_logs add column if not exists kb_version text;
