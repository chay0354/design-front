-- Clicks on product links in the personal area (measured on the site, before the
-- customer reaches the shop). Written by the backend only (service role).
create table if not exists public.product_clicks (
  id uuid primary key default gen_random_uuid(),
  url text not null,
  product_name text not null default '',
  package_id text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists product_clicks_created_idx on public.product_clicks (created_at);
alter table public.product_clicks enable row level security;
-- No policies: only the service role (backend) reads and writes.

-- Test orders: excluded from sales, revenue, statistics and influencer commissions.
alter table public.orders add column if not exists is_test boolean not null default false;

-- History of significant admin changes (shared product replaced, links changed,
-- products removed) with the data before the change, for restoring.
create table if not exists public.admin_change_log (
  id uuid primary key default gen_random_uuid(),
  entity_id text not null,
  action text not null,
  summary text not null default '',
  before jsonb,
  after jsonb,
  actor text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists admin_change_log_created_idx on public.admin_change_log (created_at desc);
alter table public.admin_change_log enable row level security;

-- Link check: availability for Israel and status changes (admin › קישורים).
alter table public.product_link_checks add column if not exists shipping_status text;      -- ok / none / unknown
alter table public.product_link_checks add column if not exists shipping_cost text;
alter table public.product_link_checks add column if not exists delivery_estimate text;
alter table public.product_link_checks add column if not exists variant_status text;       -- ok / unavailable
alter table public.product_link_checks add column if not exists status_changed_at timestamptz;
alter table public.product_link_checks add column if not exists previous_problem text;
