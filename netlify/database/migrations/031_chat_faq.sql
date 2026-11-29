-- Chat bot (#93): FAQs, synonyms and the page text index the chat searches.
-- Additive only, so the previous deploy still runs on this schema.

-- One row per FAQ. Code FAQs come from content/faq/*.md and are synced by key on the first
-- chat request after a deploy. An admin edit (#97) sets admin_edited_at; from then on sync
-- never changes the row, and a later code change is held in pending_code until an admin picks
-- which version wins. pending_hash = 'removed' means the code file was deleted.
create table if not exists faqs (
  id               uuid primary key default gen_random_uuid(),
  key              text not null unique check (key ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  question         text not null check (length(question) between 1 and 300),
  answer           text not null check (length(answer) between 1 and 2000),
  audience         text[] not null default '{public}'
                     check (cardinality(audience) > 0 and audience <@ array['public', 'customer', 'partner', 'staff', 'admin']),
  source_path      text check (source_path ~ '^/[A-Za-z0-9/_#?=&.-]*$'),
  tags             text[] not null default '{}',
  actions          text[] not null default '{}',
  featured         boolean not null default false,
  sort             integer not null default 100,
  origin           text not null default 'code' check (origin in ('code', 'admin')),
  code_hash        text,
  pending_code     jsonb,
  pending_hash     text,
  admin_edited_at  timestamptz,
  admin_edited_by  text,
  retired_at       timestamptz,
  search           tsvector,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists faqs_search_idx on faqs using gin (search);
create index if not exists faqs_audience_idx on faqs using gin (audience);

create or replace function faqs_search_update() returns trigger language plpgsql as $$
begin
  new.search :=
    setweight(to_tsvector('english', coalesce(new.question, '')), 'A') ||
    setweight(to_tsvector('english', array_to_string(new.tags, ' ')), 'B') ||
    setweight(to_tsvector('english', coalesce(new.answer, '')), 'C');
  return new;
end $$;
drop trigger if exists faqs_search_trg on faqs;
create trigger faqs_search_trg before insert or update of question, answer, tags on faqs
  for each row execute function faqs_search_update();

-- Words that mean the same thing in a question. A query word that is the term or any of its
-- synonyms matches all of them. Edited on the admin FAQ page (#97).
create table if not exists chat_synonyms (
  term        text primary key check (term ~ '^[a-z0-9]{2,40}$'),
  synonyms    text[] not null check (cardinality(synonyms) between 1 and 20),
  updated_by  text,
  updated_at  timestamptz not null default now()
);
insert into chat_synonyms (term, synonyms, updated_by) values
  ('price', array['prices', 'pricing', 'cost', 'costs', 'fee', 'fees', 'much', 'pay', 'expensive', 'cheap'], 'seed'),
  ('subscription', array['subscriptions', 'subscribe', 'plan', 'plans', 'billing', 'renew', 'renewal'], 'seed'),
  ('cancel', array['cancellation', 'unsubscribe', 'stop', 'end'], 'seed'),
  ('refund', array['refunds', 'money', 'back', 'return'], 'seed'),
  ('kits', array['kit', 'skills', 'skill', 'mcp', 'claude'], 'seed'),
  ('motiv', array['meeting', 'meetings', 'transcribe', 'transcription', 'recorder', 'notes'], 'seed'),
  ('assessment', array['assessments', 'audit', 'review', 'diagnostic', 'gap'], 'seed'),
  ('vciso', array['ciso', 'fractional', 'leadership'], 'seed'),
  ('signin', array['login', 'log', 'sign', 'password', 'account'], 'seed'),
  ('support', array['help', 'problem', 'issue', 'broken', 'bug'], 'seed'),
  ('call', array['meeting', 'talk', 'speak', 'demo', 'consultation', 'contact'], 'seed'),
  ('privacy', array['private', 'data', 'gdpr', 'ccpa', 'delete'], 'seed'),
  ('compliance', array['grc', 'soc', 'iso', 'nist', 'cmmc', 'hipaa'], 'seed')
on conflict (term) do nothing;

-- Text of the public pages (the sitemap), fetched from the site after each deploy and weekly.
create table if not exists chat_pages (
  path        text primary key check (path ~ '^/[A-Za-z0-9/_.-]*$'),
  title       text not null,
  body        text not null,
  build_id    text not null,
  fetched_at  timestamptz not null default now(),
  search      tsvector
);
create index if not exists chat_pages_search_idx on chat_pages using gin (search);

create or replace function chat_pages_search_update() returns trigger language plpgsql as $$
begin
  new.search :=
    setweight(to_tsvector('english', coalesce(new.title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(new.body, '')), 'C');
  return new;
end $$;
drop trigger if exists chat_pages_search_trg on chat_pages;
create trigger chat_pages_search_trg before insert or update of title, body on chat_pages
  for each row execute function chat_pages_search_update();

-- One row: the hash of the code FAQs last synced, and a claim so one instance indexes pages at a time.
create table if not exists chat_sync (
  id                 smallint primary key default 1 check (id = 1),
  content_hash       text,
  synced_at          timestamptz,
  detail             jsonb not null default '{}',
  pages_claimed_at   timestamptz
);
insert into chat_sync (id) values (1) on conflict (id) do nothing;
