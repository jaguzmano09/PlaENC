-- Store the last comparable manual stock valuation change beside the position.
alter table public.portfolio_positions
  add column change_pct numeric,
  add column change_compared_at timestamptz;

comment on column public.portfolio_positions.change_pct is
  'Percent change in a manually valued stock or ETF unit price compared with the prior saved valuation.';
comment on column public.portfolio_positions.change_compared_at is
  'Timestamp of the prior manual valuation used to calculate change_pct.';
