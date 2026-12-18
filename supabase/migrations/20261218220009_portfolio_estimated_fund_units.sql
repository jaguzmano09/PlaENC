alter table public.portfolio_positions
  add column if not exists fund_units_estimated boolean not null default false;
