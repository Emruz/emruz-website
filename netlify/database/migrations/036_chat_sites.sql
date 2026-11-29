-- Chat module (#99): the sites that use the chat, and which site each chat row belongs to.
-- Additive only: every existing row gets 'emruz' by default, so the previous deploy still runs.

-- One row per site. 'emruz' is the site that hosts the module (emruz.com). Other sites embed the
-- widget with /chat/embed.js; it only starts on a page whose origin is in allowed_origins.
-- visitor_key signs the optional visitor token (HS256) a site passes to say who its visitor is;
-- null means that site's visitors are always public. lead_to gets that site's leads.
create table if not exists chat_sites (
  key              text primary key check (key ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  name             text not null,
  allowed_origins  text[] not null default '{}',
  visitor_key      text check (visitor_key is null or length(visitor_key) >= 32),
  lead_to          text,
  active           boolean not null default true,
  created_at       timestamptz not null default now()
);
insert into chat_sites (key, name) values ('emruz', 'Emruz') on conflict (key) do nothing;

alter table chat_logs        add column if not exists site text not null default 'emruz';
alter table chat_leads       add column if not exists site text not null default 'emruz';
alter table ask_emruz        add column if not exists site text not null default 'emruz';
alter table kb_versions      add column if not exists site text not null default 'emruz';
alter table kb_entries       add column if not exists site text not null default 'emruz';
alter table chat_pages       add column if not exists site text not null default 'emruz';
alter table chat_review_done add column if not exists site text not null default 'emruz';

create index if not exists chat_logs_site_at_idx on chat_logs (site, at desc);
