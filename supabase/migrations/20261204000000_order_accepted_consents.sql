-- The exact purchase confirmations ("ידוע לי כי…") the customer approved at checkout, as shown at that moment.
alter table public.orders add column if not exists accepted_consents jsonb not null default '[]'::jsonb;
