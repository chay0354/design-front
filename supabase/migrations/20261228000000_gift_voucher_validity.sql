-- Gift vouchers carry their own expiry date. New vouchers: two years from the purchase, until the end of that day in
-- Israel. Vouchers sold before this change keep the five years that were printed on them.
alter table public.gift_vouchers add column if not exists valid_until timestamptz;

update public.gift_vouchers
set valid_until = (((created_at at time zone 'Asia/Jerusalem')::date + interval '5 years' + interval '1 day - 1 second') at time zone 'Asia/Jerusalem')
where valid_until is null;

alter table public.gift_vouchers
  alter column valid_until set default (((now() at time zone 'Asia/Jerusalem')::date + interval '2 years' + interval '1 day - 1 second') at time zone 'Asia/Jerusalem'),
  alter column valid_until set not null;

-- Same atomic redemption as before, and never after the expiry date.
create or replace function public.redeem_gift_voucher(p_voucher_id uuid, p_packages integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_remaining integer;
  v_use integer;
begin
  if p_packages is null or p_packages <= 0 then
    return 0;
  end if;

  select packages_count - packages_redeemed into v_remaining
  from public.gift_vouchers
  where id = p_voucher_id and status <> 'cancelled' and valid_until >= now()
  for update;

  if v_remaining is null or v_remaining <= 0 then
    return 0;
  end if;

  v_use := least(v_remaining, p_packages);

  update public.gift_vouchers
  set packages_redeemed = packages_redeemed + v_use,
      status = case
        when packages_redeemed + v_use >= packages_count then 'redeemed'
        else 'partially_redeemed'
      end,
      updated_at = now()
  where id = p_voucher_id;

  return v_use;
end;
$$;

revoke all on function public.redeem_gift_voucher(uuid, integer) from public, anon, authenticated;
