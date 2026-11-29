-- Full name entered on the checkout contact step.
alter table public.orders add column if not exists customer_name text not null default '';
