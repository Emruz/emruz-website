-- Chat customer admin (#102): who manages each organization, invitations, and review marks per
-- organization. Additive only, so the previous deploy still runs.

-- Owners manage everything, people included; editors manage content.
create table if not exists chat_members (
  org         text not null references chat_orgs(key) on delete cascade,
  account_id  uuid not null references accounts(id) on delete cascade,
  role        text not null check (role in ('owner', 'editor')),
  added_by    text,
  created_at  timestamptz not null default now(),
  primary key (org, account_id)
);
create index if not exists chat_members_account_idx on chat_members (account_id);

-- An invitation by email, accepted by signing in with that address. Only the token's hash is
-- kept; it works once and expires.
create table if not exists chat_invites (
  id           uuid primary key default gen_random_uuid(),
  org          text not null references chat_orgs(key) on delete cascade,
  email        text not null check (email = lower(email) and length(email) <= 254),
  role         text not null check (role in ('owner', 'editor')),
  token_hash   text not null unique,
  invited_by   text,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  accepted_at  timestamptz,
  revoked_at   timestamptz
);
create index if not exists chat_invites_org_idx on chat_invites (org, created_at desc);
create unique index if not exists chat_invites_open_idx on chat_invites (org, email) where accepted_at is null and revoked_at is null;

-- Review marks per organization (chat_review_done is keyed by question alone, for emruz.com)
create table if not exists chat_org_review_done (
  org            text not null references chat_orgs(key) on delete cascade,
  question_norm  text not null,
  kb             uuid,
  entry_key      text,
  done_by        text,
  done_at        timestamptz not null default now(),
  primary key (org, question_norm)
);
