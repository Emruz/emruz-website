-- Product waitlists (#113): "Coming soon" products such as Motiv Brain take sign-ups with double
-- opt-in, like the newsletter. A new table only, so the previous deploy still runs against it.
create table if not exists waitlist (
  id uuid primary key default gen_random_uuid(),
  product text not null,
  email text not null,
  token text not null unique,
  confirmed_at timestamptz,
  left_at timestamptz,
  created_at timestamptz not null default now(),
  unique (product, email)
);
