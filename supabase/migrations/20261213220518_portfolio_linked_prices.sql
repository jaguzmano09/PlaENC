alter table public.portfolio_positions
  add column pricing_key text check (length(pricing_key) between 1 and 512),
  add column fund_units numeric(24,10) check (fund_units > 0),
  add column price_checked_at timestamptz,
  add constraint portfolio_pricing_source check (
    (pricing_key is null and fund_units is null) or
    (pricing_key is not null and (
      (asset_type in ('stock','etf') and pricing_key like 'trii:%' and fund_units is null) or
      (asset_type='fund' and pricing_key ~ '^sfc:[0-9]{1,12}:[0-9]{1,12}:[a-f0-9]{64}$' and fund_units is not null)
    ))
  );
grant update(current_value, valued_at, change_pct, change_compared_at, price_checked_at, updated_at)
  on public.portfolio_positions to service_role;
create index portfolio_fund_refresh on public.portfolio_positions(price_checked_at nulls first)
  where pricing_key like 'sfc:%';
