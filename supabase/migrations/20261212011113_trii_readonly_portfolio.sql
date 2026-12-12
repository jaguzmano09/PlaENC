-- Private, read-only Trii connection and immutable portfolio snapshots.
-- OAuth ciphertext is application-encrypted; no authenticated Data API role can read it.

create table public.trii_oauth_vault (
  user_id uuid primary key references auth.users(id) on delete cascade,
  token_ciphertext text not null,
  token_key_version smallint not null default 1 check (token_key_version = 1),
  granted_scopes text[] not null check (
    granted_scopes <@ array['profile:read','balance:read','portfolio:read','profits:read','movements:read','market:read']::text[]
  ),
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.trii_oauth_vault enable row level security;
revoke all on public.trii_oauth_vault from public, anon, authenticated;
grant select, insert, update, delete on public.trii_oauth_vault to service_role;

create table public.portfolio_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('trii')),
  captured_at timestamptz not null default now(),
  unique (id, user_id)
);
create index portfolio_snapshots_owner_time_idx on public.portfolio_snapshots(user_id, captured_at desc);

create table public.portfolio_snapshot_positions (
  id uuid primary key default gen_random_uuid(),
  snapshot_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  provider_asset_id text not null check (length(provider_asset_id) between 1 and 160),
  asset_name text not null check (length(btrim(asset_name)) between 1 and 160),
  asset_type text not null check (asset_type in ('stock', 'etf', 'crypto', 'fixed_income', 'real_estate', 'cash', 'other')),
  ticker text check (ticker is null or length(ticker) <= 24),
  quantity numeric(28,12) not null check (quantity >= 0),
  cost_basis numeric(24,8) check (cost_basis is null or cost_basis >= 0),
  current_value numeric(24,8) check (current_value is null or current_value >= 0),
  currency_code text not null check (currency_code ~ '^[A-Z]{3,8}$'),
  created_at timestamptz not null default now(),
  foreign key (snapshot_id, user_id) references public.portfolio_snapshots(id, user_id) on delete cascade,
  unique (snapshot_id, provider_asset_id)
);
create index portfolio_snapshot_positions_owner_idx on public.portfolio_snapshot_positions(user_id, snapshot_id);

alter table public.portfolio_snapshots enable row level security;
alter table public.portfolio_snapshot_positions enable row level security;
create policy portfolio_snapshots_select_own on public.portfolio_snapshots
  for select to authenticated using ((select auth.uid()) = user_id);
create policy portfolio_snapshot_positions_select_own on public.portfolio_snapshot_positions
  for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.portfolio_snapshots, public.portfolio_snapshot_positions from public, anon;
grant select on public.portfolio_snapshots, public.portfolio_snapshot_positions to authenticated;
grant select, insert, update, delete on public.portfolio_snapshots, public.portfolio_snapshot_positions to service_role;
