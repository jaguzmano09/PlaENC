-- A manually recorded fund contribution has no verified participation units or NAV.
alter table public.portfolio_positions
  add column contribution_date date;

alter table public.portfolio_positions
  drop constraint portfolio_positions_asset_type_check;

alter table public.portfolio_positions
  add constraint portfolio_positions_asset_type_check
  check (asset_type in ('stock', 'etf', 'fund', 'crypto', 'fixed_income', 'real_estate', 'cash', 'other'));

alter table public.portfolio_positions
  add constraint portfolio_positions_fund_contribution_check
  check (asset_type <> 'fund' or (contribution_date is not null and quantity = 1));
