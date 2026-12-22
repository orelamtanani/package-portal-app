-- Which Stripe customer belongs to which portal account, separately for test and live mode.
-- Only the billing function (secret key) reads or writes this table; accounts cannot reach it.
create table public.billing_customers (
  user_id uuid not null references auth.users (id) on delete cascade,
  livemode boolean not null,
  stripe_customer_id text not null unique,
  created_at timestamptz not null default now(),
  primary key (user_id, livemode)
);
alter table public.billing_customers enable row level security;
revoke all on public.billing_customers from anon, authenticated;
grant select, insert, update, delete on public.billing_customers to service_role;
