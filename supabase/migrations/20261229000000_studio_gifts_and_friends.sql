-- Studio gifts: packages the studio gives for free. They are redeemed like any voucher, and kept apart from sold ones.
alter table public.gift_vouchers add column if not exists source text not null default 'purchase';
alter table public.gift_vouchers drop constraint if exists gift_vouchers_source_check;
alter table public.gift_vouchers add constraint gift_vouchers_source_check check (source in ('purchase', 'studio'));
alter table public.gift_vouchers add column if not exists internal_note text not null default '';

-- Petite Friends: one personal code per club member, and one referral per friend.
create table if not exists public.friend_codes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.friend_referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references auth.users(id) on delete cascade,
  friend_id uuid not null unique references auth.users(id) on delete cascade,
  -- the friend's paid order that opened the reward
  order_id uuid not null references public.orders(id) on delete cascade,
  -- the member's order that used the reward; written before that order exists, so it has no foreign key
  reward_order_id uuid,
  reward_at timestamptz,
  created_at timestamptz not null default now(),
  constraint friend_referrals_not_self check (referrer_id <> friend_id)
);
create index if not exists friend_referrals_referrer_idx on public.friend_referrals (referrer_id);

-- Only the server reads and writes these.
alter table public.friend_codes enable row level security;
alter table public.friend_referrals enable row level security;
revoke all on public.friend_codes, public.friend_referrals from anon, authenticated;
grant all on public.friend_codes, public.friend_referrals to service_role;

-- Order numbers are shown as PD-10482: new orders continue from five digits. Existing orders keep their numbers.
select setval('public.order_number_seq', greatest((select last_value from public.order_number_seq), 10000));
