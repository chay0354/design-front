-- A studio gift can be personal: only the account with this email redeems it. Empty = whoever holds the code.
alter table public.gift_vouchers add column if not exists bound_email text not null default '';
-- Who issued the studio gift, for the list in the admin.
alter table public.gift_vouchers add column if not exists issued_by text not null default '';
