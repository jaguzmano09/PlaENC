create table public.portfolio_manual_activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  broker_name text not null check (length(btrim(broker_name)) between 1 and 100),
  asset_name text not null check (length(btrim(asset_name)) between 1 and 120),
  movement_type text not null check (movement_type in ('buy','sell','deposit','withdrawal')),
  occurred_at date not null check (occurred_at between date '1900-01-01' and (now() at time zone 'America/Bogota')::date),
  amount numeric(20,6) not null check (amount > 0 and amount < 1e14),
  quantity numeric(24,10) check (quantity is null or (quantity > 0 and quantity < 1e14)),
  currency_code text not null check (currency_code ~ '^[A-Z]{3,5}$')
);
create index portfolio_manual_activity_owner on public.portfolio_manual_activity(user_id, occurred_at desc);
alter table public.portfolio_manual_activity enable row level security;
revoke all on public.portfolio_manual_activity from public, anon, authenticated;
grant select, insert, delete on public.portfolio_manual_activity to authenticated;
create policy manual_activity_owner on public.portfolio_manual_activity for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
