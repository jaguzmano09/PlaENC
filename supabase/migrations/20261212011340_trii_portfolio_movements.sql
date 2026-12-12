-- Imported broker activity is informational and never becomes a PlaENC transaction.
create table public.portfolio_provider_movements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider = 'trii'),
  external_movement_id text not null check (length(external_movement_id) between 1 and 160),
  movement_type text not null check (movement_type in ('buy', 'sell', 'dividend', 'deposit', 'withdrawal', 'fee', 'other')),
  asset_name text check (asset_name is null or length(asset_name) <= 160),
  ticker text check (ticker is null or length(ticker) <= 24),
  quantity numeric(28,12) check (quantity is null or quantity >= 0),
  amount numeric(24,8) check (amount is null or amount >= 0),
  currency_code text not null check (currency_code ~ '^[A-Z]{3,8}$'),
  occurred_at timestamptz not null,
  imported_at timestamptz not null default now(),
  unique (user_id, provider, external_movement_id)
);
create index portfolio_provider_movements_owner_time_idx on public.portfolio_provider_movements(user_id, occurred_at desc);
alter table public.portfolio_provider_movements enable row level security;
create policy portfolio_provider_movements_select_own on public.portfolio_provider_movements
  for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.portfolio_provider_movements from public, anon;
grant select on public.portfolio_provider_movements to authenticated;
grant select, insert, update, delete on public.portfolio_provider_movements to service_role;
