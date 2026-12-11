-- Motiv update feed (#166). New tables only, so the previous deploy runs unchanged.
-- Daily totals only: one row per day, version and platform. No row per check, no IP, device or account.
create table if not exists motiv_update_checks (
  day     date not null,
  version text not null check (length(version) <= 50),
  target  text not null check (target in ('darwin', 'windows', 'linux')),
  arch    text not null check (arch in ('aarch64', 'x86_64')),
  count   integer not null default 0,
  primary key (day, version, target, arch)
);
create table if not exists motiv_upgrade_reports (
  day          date not null,
  from_version text not null check (length(from_version) <= 50),
  to_version   text not null check (length(to_version) <= 50),
  target       text not null check (target in ('darwin', 'windows', 'linux')),
  arch         text not null check (arch in ('aarch64', 'x86_64')),
  result       text not null check (result in ('success', 'failure')),
  tier         text not null check (tier in ('free', 'pro')),
  count        integer not null default 0,
  primary key (day, from_version, to_version, target, arch, result, tier)
);
