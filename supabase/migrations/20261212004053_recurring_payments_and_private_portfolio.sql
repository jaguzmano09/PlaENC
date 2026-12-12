-- Private recurring obligations and manually maintained investment positions.
-- Neither feature contributes automatically to account balances or budgets.

create table public.recurring_obligations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  description text check (description is null or length(description) <= 500),
  recurrence text not null check (recurrence in ('weekly', 'monthly', 'quarterly', 'annual', 'every_n_days')),
  interval_days integer check (interval_days is null or interval_days between 1 and 365),
  start_date date not null,
  end_date date,
  expected_amount numeric(18,6) check (expected_amount is null or expected_amount > 0),
  currency_code text not null default 'COP' check (currency_code ~ '^[A-Z]{3,5}$'),
  paused_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check (end_date is null or end_date >= start_date),
  check ((recurrence = 'every_n_days') = (interval_days is not null))
);

create index recurring_obligations_owner_active_idx
  on public.recurring_obligations (user_id, start_date)
  where paused_at is null and archived_at is null;

alter table public.transactions
  add column recurring_obligation_id uuid,
  add column recurring_due_date date,
  add constraint transactions_recurring_obligation_owner_fkey
    foreign key (recurring_obligation_id, user_id)
    references public.recurring_obligations (id, user_id) on delete set null (recurring_obligation_id),
  add constraint transactions_recurring_link_pair_check
    check (recurring_obligation_id is null or recurring_due_date is not null);

create unique index transactions_recurring_occurrence_unique
  on public.transactions (recurring_obligation_id, recurring_due_date)
  where recurring_obligation_id is not null;

create or replace function public.validate_recurring_obligation_transaction()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_obligation public.recurring_obligations%rowtype;
begin
  if new.recurring_obligation_id is null then
    return new;
  end if;
  if new.type <> 'Gasto' or new.status <> 'confirmada' or new.recurring_due_date is null then
    raise exception 'Recurring obligations can only link to a confirmed expense';
  end if;
  select * into v_obligation
  from public.recurring_obligations
  where id = new.recurring_obligation_id and user_id = new.user_id;
  if not found or new.user_id <> (select auth.uid()) then
    raise exception 'Recurring obligation is unavailable';
  end if;
  if new.occurred_at < v_obligation.start_date
    or (v_obligation.end_date is not null and new.occurred_at > v_obligation.end_date) then
    raise exception 'Expense date is outside the recurring obligation period';
  end if;
  return new;
end;
$$;

create trigger transactions_validate_recurring_obligation
  before insert on public.transactions
  for each row execute function public.validate_recurring_obligation_transaction();

revoke all on function public.validate_recurring_obligation_transaction() from public, anon, authenticated;

create table public.portfolio_positions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  asset_name text not null check (length(btrim(asset_name)) between 1 and 120),
  asset_type text not null check (asset_type in ('stock', 'etf', 'crypto', 'fixed_income', 'real_estate', 'cash', 'other')),
  ticker text check (ticker is null or length(ticker) <= 24),
  broker_name text not null check (length(btrim(broker_name)) between 1 and 100),
  quantity numeric(24,10) not null check (quantity > 0),
  cost_basis numeric(20,6) not null check (cost_basis >= 0),
  current_value numeric(20,6) check (current_value is null or current_value >= 0),
  currency_code text not null check (currency_code ~ '^[A-Z]{3,5}$'),
  valued_at timestamptz,
  notes text check (notes is null or length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index portfolio_positions_owner_idx on public.portfolio_positions (user_id, broker_name, asset_name);

alter table public.recurring_obligations enable row level security;
alter table public.portfolio_positions enable row level security;

create policy recurring_obligations_select_own on public.recurring_obligations
  for select to authenticated using ((select auth.uid()) = user_id);
create policy recurring_obligations_insert_own on public.recurring_obligations
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy recurring_obligations_update_own on public.recurring_obligations
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy portfolio_positions_select_own on public.portfolio_positions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy portfolio_positions_insert_own on public.portfolio_positions
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy portfolio_positions_update_own on public.portfolio_positions
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy portfolio_positions_delete_own on public.portfolio_positions
  for delete to authenticated using ((select auth.uid()) = user_id);

grant select, insert, update on public.recurring_obligations to authenticated;
grant select, insert, update, delete on public.portfolio_positions to authenticated;
grant select on public.recurring_obligations, public.portfolio_positions to service_role;
revoke all on public.recurring_obligations, public.portfolio_positions from anon;
