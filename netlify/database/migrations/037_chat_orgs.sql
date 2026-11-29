-- Chat product (#100): organizations, their knowledge bases and bots, and which bot answers on
-- which pages of each site. Additive only: emruz.com's knowledge base tables (kb_versions,
-- kb_entries) don't change, and every existing row belongs to the 'emruz' organization.

-- A customer, or Emruz itself ('host': audiences, actions, Ask Emruz and the app API).
create table if not exists chat_orgs (
  key         text primary key check (key ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  name        text not null,
  kind        text not null default 'customer' check (kind in ('host', 'customer')),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
insert into chat_orgs (key, name, kind) values ('emruz', 'Emruz', 'host') on conflict (key) do nothing;

alter table chat_sites add column if not exists org text not null default 'emruz' references chat_orgs(key);

-- Knowledge bases. 'github' is emruz-kb (kb_versions, kb_entries); 'db' ones live in the tables
-- below, with a 'draft' version that admins edit and numbered versions v1, v2... when published.
-- hold serves an older published version instead of the newest.
create table if not exists chat_kbs (
  id          uuid primary key default gen_random_uuid(),
  org         text not null references chat_orgs(key) on delete cascade,
  key         text not null check (key ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  name        text not null,
  source      text not null default 'db' check (source in ('github', 'db')),
  hold        text check (hold is null or hold ~ '^v[1-9][0-9]{0,5}$'),
  created_at  timestamptz not null default now(),
  unique (org, key)
);
insert into chat_kbs (org, key, name, source) values ('emruz', 'emruz', 'Emruz', 'github') on conflict (org, key) do nothing;

create table if not exists chat_kb_versions (
  kb            uuid not null references chat_kbs(id) on delete cascade,
  version       text not null check (version = 'draft' or version ~ '^v[1-9][0-9]{0,5}$'),
  published_at  timestamptz,
  published_by  text,
  entries       integer not null default 0,
  synonyms      jsonb not null default '[]',
  primary key (kb, version),
  check ((version = 'draft') = (published_at is null))
);
create index if not exists chat_kb_versions_published_idx on chat_kb_versions (kb, published_at desc) where published_at is not null;

create table if not exists chat_kb_entries (
  kb           uuid not null,
  version      text not null,
  key          text not null check (key ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  question     text not null check (length(question) between 1 and 300),
  answer       text not null check (length(answer) between 1 and 8000),
  source_path  text,
  tags         text[] not null default '{}',
  featured     boolean not null default false,
  sort         integer not null default 100,
  search       tsvector,
  primary key (kb, version, key),
  foreign key (kb, version) references chat_kb_versions(kb, version) on delete cascade
);
create index if not exists chat_kb_entries_search_idx on chat_kb_entries using gin (search);
-- Same weights as kb_entries: question A, tags B, answer C
drop trigger if exists chat_kb_entries_search_trg on chat_kb_entries;
create trigger chat_kb_entries_search_trg before insert or update of question, answer, tags on chat_kb_entries
  for each row execute function kb_entries_search_update();

-- A bot: how the chat looks, and the knowledge bases it answers from, searched in order.
create table if not exists chat_bots (
  id          uuid primary key default gen_random_uuid(),
  org         text not null references chat_orgs(key) on delete cascade,
  key         text not null check (key ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  name        text not null check (length(name) between 1 and 60),
  greeting    text check (length(greeting) <= 300),
  color       text check (color ~ '^#[0-9a-f]{6}$'),
  kbs         uuid[] not null default '{}',
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (org, key)
);
insert into chat_bots (org, key, name, kbs)
  select 'emruz', 'questions', 'Questions', array[id] from chat_kbs where org = 'emruz' and key = 'emruz'
  on conflict (org, key) do nothing;

alter table chat_sites add column if not exists default_bot uuid references chat_bots(id) on delete set null;
update chat_sites set default_bot = (select id from chat_bots where org = 'emruz' and key = 'questions')
  where key = 'emruz' and default_bot is null;

-- Which bot answers where on a site: the first matching rule, by position, else the site's default.
-- 'prefix' matches the path and anything under it; 'pattern' is a glob (* within one segment, ** across).
create table if not exists chat_routes (
  id        uuid primary key default gen_random_uuid(),
  site      text not null references chat_sites(key) on delete cascade,
  position  integer not null default 100,
  match     text not null default 'prefix' check (match in ('prefix', 'pattern')),
  path      text not null check (path ~ '^/[A-Za-z0-9/_.*~-]{0,200}$'),
  bot       uuid not null references chat_bots(id) on delete cascade
);
create index if not exists chat_routes_site_idx on chat_routes (site, position);

-- Where each answer and lead came from
alter table chat_logs        add column if not exists org text not null default 'emruz';
alter table chat_logs        add column if not exists bot uuid;
alter table chat_logs        add column if not exists kb uuid;
alter table chat_leads       add column if not exists org text not null default 'emruz';
alter table chat_leads       add column if not exists bot uuid;
alter table chat_review_done add column if not exists org text not null default 'emruz';
alter table chat_review_done add column if not exists kb uuid;
create index if not exists chat_logs_org_at_idx on chat_logs (org, at desc);
