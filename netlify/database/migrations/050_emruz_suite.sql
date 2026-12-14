-- Emruz Suite (#140): Motiv Pro, Motiv Brain and Kit Pass in one purchase.
-- New columns have defaults and new rows are closed offers, so the previous deploy runs unchanged.

-- A suite purchase is a Motiv subscription marked as the suite: one ID, one lease (features include
-- "brain"), and every kit pack while it grants a lease.
alter table subscriptions add column if not exists edition text not null default 'pro';
do $$ begin
  alter table subscriptions add constraint subscriptions_edition_check check (edition in ('pro', 'suite'));
exception when duplicate_object then null; end $$;
-- The founder lifetime is a reservation (#114); a reservation becomes at most one subscription.
alter table subscriptions add column if not exists reservation_id uuid unique references reservations(id) on delete set null;
create index if not exists subscriptions_suite_account_idx on subscriptions (account_id) where edition = 'suite';

-- Waiting list and the founder offer ($799), closed until opened on /admin/launch.
insert into waitlist_products (key, name, beta_places) values ('emruz-suite', 'Emruz Suite', null)
  on conflict (key) do nothing;
insert into product_offers (product, founder_key, founder_cents, founder_cap, regular_monthly, regular_annual)
  values ('emruz-suite', 'suite_founder_lifetime', 79900, 152, 2900, 27900)
  on conflict (product) do nothing;
