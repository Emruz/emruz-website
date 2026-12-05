-- Hashed licence keys and signed links (#114): nothing stored here works as a link or a key if the
-- database is copied. Links are signed with LINK_SIGNING_SECRET instead of stored tokens; licence
-- keys are stored as a SHA-256 hash and their last four characters. The tables are new in this
-- release batch (#113, #114), so relaxing the columns doesn't affect the previous deploy.
alter table waitlist alter column token drop not null;
alter table reservations alter column cancel_token drop not null;
alter table product_licences alter column licence_key drop not null;
alter table product_licences add column if not exists key_hash text unique;
alter table product_licences add column if not exists key_last4 text check (key_last4 is null or key_last4 ~ '^[0-9A-Z]{4}$');

-- Move anything already stored to the new form and drop the plain values
update product_licences set key_hash = encode(sha256(convert_to(licence_key, 'UTF8')), 'hex'), key_last4 = right(licence_key, 4), licence_key = null
  where licence_key is not null;
update waitlist set token = null where token is not null;
update reservations set cancel_token = null where cancel_token is not null;
