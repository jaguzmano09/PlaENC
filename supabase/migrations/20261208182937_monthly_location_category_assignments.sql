-- Keep category-to-location assignments period-scoped. Transaction rows keep
-- their own category snapshots; this table controls the location's current
-- monthly assignment and the default inherited by later months.
create table public.location_category_assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  period_month date not null check (extract(day from period_month) = 1),
  account_id uuid not null references public.accounts(id) on delete cascade,
  wallet_id uuid references public.wallets(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint location_category_assignments_location_check check (
    wallet_id is not null or account_id is not null
  )
);

create unique index location_category_assignments_account_period_key
  on public.location_category_assignments(user_id, account_id, period_month)
  where wallet_id is null;
create unique index location_category_assignments_wallet_period_key
  on public.location_category_assignments(user_id, wallet_id, period_month)
  where wallet_id is not null;
create index location_category_assignments_category_period_idx
  on public.location_category_assignments(user_id, category_id, period_month desc, created_at desc);

alter table public.location_category_assignments enable row level security;
revoke all on public.location_category_assignments from public, anon, authenticated;
grant select on public.location_category_assignments to authenticated;
create policy "Users can read their own monthly location categories"
  on public.location_category_assignments for select to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.get_effective_location_category(
  p_user_id uuid,
  p_account_id uuid,
  p_wallet_id uuid,
  p_period_month date
)
returns uuid
language sql
stable
security invoker
set search_path = ''
as $$
  with location as (
    select case when p_wallet_id is null then a.category_id else w.category_id end as legacy_category
    from public.accounts a
    left join public.wallets w on w.id = p_wallet_id and w.account_id = a.id and w.user_id = a.user_id
    where a.id = p_account_id and a.user_id = p_user_id
  ), exact_assignment as (
    select assignment.category_id
    from public.location_category_assignments assignment
    where assignment.user_id = p_user_id
      and assignment.account_id = p_account_id
      and assignment.wallet_id is not distinct from p_wallet_id
      and assignment.period_month = p_period_month
    order by assignment.created_at desc
    limit 1
  ), last_location_assignment as (
    select assignment.category_id, assignment.account_id, assignment.wallet_id
    from public.location_category_assignments assignment
    where assignment.user_id = p_user_id
      and assignment.account_id = p_account_id
      and assignment.wallet_id is not distinct from p_wallet_id
      and assignment.period_month < p_period_month
    order by assignment.period_month desc, assignment.created_at desc
    limit 1
  ), active_inherited_assignment as (
    select prior.category_id
    from last_location_assignment prior
    where exists (
      select 1
      from public.location_category_assignments newest
      where newest.user_id = p_user_id
        and newest.category_id = prior.category_id
        and newest.period_month <= p_period_month
        and newest.account_id = prior.account_id
        and newest.wallet_id is not distinct from prior.wallet_id
        and not exists (
          select 1
          from public.location_category_assignments later
          where later.user_id = newest.user_id
            and later.category_id = newest.category_id
            and later.period_month <= p_period_month
            and (later.period_month, later.created_at) > (newest.period_month, newest.created_at)
        )
    )
  ), legacy_assignment as (
    select location.legacy_category
    from location
    where location.legacy_category is not null
      and not exists (
        select 1 from public.location_category_assignments assignment
        where assignment.user_id = p_user_id
          and assignment.account_id = p_account_id
          and assignment.wallet_id is not distinct from p_wallet_id
          and assignment.period_month <= p_period_month
      )
      and not exists (
        select 1 from public.location_category_assignments assignment
        where assignment.user_id = p_user_id
          and assignment.category_id = location.legacy_category
          and assignment.period_month <= p_period_month
      )
  )
  select coalesce(
    (select category_id from exact_assignment),
    (select category_id from active_inherited_assignment),
    (select legacy_category from legacy_assignment)
  );
$$;

revoke all on function public.get_effective_location_category(uuid, uuid, uuid, date) from public, anon;
grant execute on function public.get_effective_location_category(uuid, uuid, uuid, date) to authenticated;
grant execute on function public.get_effective_location_category(uuid, uuid, uuid, date) to service_role;

create or replace function public.get_month_location_categories(p_period_month date)
returns table(location_type text, location_id uuid, account_id uuid, category_id uuid)
language sql
stable
security invoker
set search_path = ''
as $$
  select 'account'::text, a.id, a.id,
    public.get_effective_location_category((select auth.uid()), a.id, null, p_period_month)
  from public.accounts a
  where a.user_id = (select auth.uid())
    and not a.has_wallets
    and not exists (select 1 from public.wallets w where w.account_id = a.id)
  union all
  select 'wallet'::text, w.id, w.account_id,
    public.get_effective_location_category((select auth.uid()), w.account_id, w.id, p_period_month)
  from public.wallets w
  where w.user_id = (select auth.uid());
$$;

revoke all on function public.get_month_location_categories(date) from public, anon;
grant execute on function public.get_month_location_categories(date) to authenticated;

create or replace function public.get_month_location_categories_for_rollover(p_period_month date)
returns table(user_id uuid, location_type text, location_id uuid, category_id uuid)
language sql
stable
security invoker
set search_path = ''
as $$
  select a.user_id, 'account'::text, a.id,
    public.get_effective_location_category(a.user_id, a.id, null, p_period_month)
  from public.accounts a
  where not a.has_wallets and not exists (select 1 from public.wallets w where w.account_id = a.id)
  union all
  select w.user_id, 'wallet'::text, w.id,
    public.get_effective_location_category(w.user_id, w.account_id, w.id, p_period_month)
  from public.wallets w;
$$;

revoke all on function public.get_month_location_categories_for_rollover(date) from public, anon, authenticated;
grant execute on function public.get_month_location_categories_for_rollover(date) to service_role;

create or replace function public.record_monthly_transaction_location_categories()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  period_start date;
  source_owner uuid;
  destination_owner uuid;
  category_owner uuid;
  source_has_wallets boolean;
  destination_has_wallets boolean;
  current_category uuid;
begin
  if new.status <> 'confirmada' or new.type not in ('Ingreso', 'Transferencia') then
    return new;
  end if;
  if auth.uid() is distinct from new.user_id then
    raise exception 'Monthly category assignments must belong to the signed-in user';
  end if;

  period_start := date_trunc('month', new.occurred_at::timestamp)::date;
  if new.type = 'Transferencia' then
    perform a.id from public.accounts a
    where a.id in (new.account_id, new.destination_account_id)
    order by a.id for update;
  else
    perform a.id from public.accounts a where a.id = new.account_id for update;
  end if;
  select a.user_id, a.has_wallets or exists (
    select 1 from public.wallets w where w.account_id = a.id
  ) into source_owner, source_has_wallets
  from public.accounts a where a.id = new.account_id;
  if source_owner is distinct from new.user_id then
    raise exception 'Source account must belong to the transaction owner';
  end if;
  if (source_has_wallets and new.wallet_id is null)
    or (new.wallet_id is not null and not exists (
      select 1 from public.wallets w where w.id = new.wallet_id and w.account_id = new.account_id and w.user_id = new.user_id
    )) then
    raise exception 'Choose a valid source pocket';
  end if;

  select c.user_id into category_owner from public.categories c where c.id = new.category_id;
  if category_owner is distinct from new.user_id then
    raise exception 'Source category must belong to the transaction owner';
  end if;
  current_category := public.get_effective_location_category(new.user_id, new.account_id, new.wallet_id, period_start);
  if current_category is distinct from new.category_id and exists (
    select 1 from public.transactions t
    where t.user_id = new.user_id and t.status = 'confirmada'
      and t.occurred_at >= period_start and t.occurred_at < (period_start + interval '1 month')
      and ((new.wallet_id is not null and (t.wallet_id = new.wallet_id or t.destination_wallet_id = new.wallet_id))
        or (new.wallet_id is null and t.wallet_id is null and t.account_id = new.account_id
          or new.wallet_id is null and t.destination_wallet_id is null and t.destination_account_id = new.account_id))
  ) then
    raise exception 'La categoría de esta ubicación no se puede cambiar en un periodo con movimientos confirmados';
  end if;

  if new.wallet_id is null then
    insert into public.location_category_assignments(user_id, period_month, account_id, wallet_id, category_id)
    values (new.user_id, period_start, new.account_id, null, new.category_id)
    on conflict (user_id, account_id, period_month) where wallet_id is null
    do update set category_id = excluded.category_id, created_at = now()
    where public.location_category_assignments.category_id is distinct from excluded.category_id;
  else
    insert into public.location_category_assignments(user_id, period_month, account_id, wallet_id, category_id)
    values (new.user_id, period_start, new.account_id, new.wallet_id, new.category_id)
    on conflict (user_id, wallet_id, period_month) where wallet_id is not null
    do update set category_id = excluded.category_id, created_at = now()
    where public.location_category_assignments.category_id is distinct from excluded.category_id;
  end if;

  if new.type = 'Transferencia' then
    select a.user_id, a.has_wallets or exists (
      select 1 from public.wallets w where w.account_id = a.id
    ) into destination_owner, destination_has_wallets
    from public.accounts a where a.id = new.destination_account_id;
    if destination_owner is distinct from new.user_id then
      raise exception 'Destination account must belong to the transaction owner';
    end if;
    if (destination_has_wallets and new.destination_wallet_id is null)
      or (new.destination_wallet_id is not null and not exists (
        select 1 from public.wallets w where w.id = new.destination_wallet_id and w.account_id = new.destination_account_id and w.user_id = new.user_id
      )) then
      raise exception 'Choose a valid destination pocket';
    end if;
    select c.user_id into category_owner from public.categories c where c.id = new.destination_category_id;
    if category_owner is distinct from new.user_id then
      raise exception 'Destination category must belong to the transaction owner';
    end if;
    current_category := public.get_effective_location_category(new.user_id, new.destination_account_id, new.destination_wallet_id, period_start);
    if current_category is distinct from new.destination_category_id and exists (
      select 1 from public.transactions t
      where t.user_id = new.user_id and t.status = 'confirmada'
        and t.occurred_at >= period_start and t.occurred_at < (period_start + interval '1 month')
        and ((new.destination_wallet_id is not null and (t.wallet_id = new.destination_wallet_id or t.destination_wallet_id = new.destination_wallet_id))
          or (new.destination_wallet_id is null and t.wallet_id is null and t.account_id = new.destination_account_id
            or new.destination_wallet_id is null and t.destination_wallet_id is null and t.destination_account_id = new.destination_account_id))
    ) then
      raise exception 'La categoría del destino no se puede cambiar en un periodo con movimientos confirmados';
    end if;

    if new.destination_wallet_id is null then
      insert into public.location_category_assignments(user_id, period_month, account_id, wallet_id, category_id)
      values (new.user_id, period_start, new.destination_account_id, null, new.destination_category_id)
      on conflict (user_id, account_id, period_month) where wallet_id is null
      do update set category_id = excluded.category_id, created_at = now()
      where public.location_category_assignments.category_id is distinct from excluded.category_id;
    else
      insert into public.location_category_assignments(user_id, period_month, account_id, wallet_id, category_id)
      values (new.user_id, period_start, new.destination_account_id, new.destination_wallet_id, new.destination_category_id)
      on conflict (user_id, wallet_id, period_month) where wallet_id is not null
      do update set category_id = excluded.category_id, created_at = now()
      where public.location_category_assignments.category_id is distinct from excluded.category_id;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.record_monthly_transaction_location_categories() from public, anon, authenticated;

drop trigger if exists transactions_record_monthly_location_categories on public.transactions;
create trigger transactions_record_monthly_location_categories
before insert or update of status, type, occurred_at, account_id, wallet_id, category_id,
  destination_account_id, destination_wallet_id, destination_category_id on public.transactions
for each row execute function public.record_monthly_transaction_location_categories();

-- Monthly locations now resolve categories from the period-scoped assignment
-- history, falling back to the legacy account/pocket category when untouched.
create or replace function public.get_transaction_location_status(p_period_month date)
returns table (
  location_type text,
  location_id uuid,
  account_id uuid,
  account_name text,
  location_name text,
  category_id uuid,
  category_name text,
  assigned_amount numeric,
  rollover_amount numeric,
  transfer_in numeric,
  transfer_out numeric,
  spent numeric,
  available_amount numeric,
  budget_assigned boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  with targets as (
    select 'account'::text as location_type, a.id as location_id, a.id as account_id,
      a.name as account_name, a.name as location_name,
      public.get_effective_location_category((select auth.uid()), a.id, null, p_period_month) as category_id
    from public.accounts a
    where a.user_id = (select auth.uid()) and not a.has_wallets
      and not exists (select 1 from public.wallets w where w.account_id = a.id)
    union all
    select 'wallet'::text, w.id, a.id, a.name, w.name,
      public.get_effective_location_category((select auth.uid()), a.id, w.id, p_period_month)
    from public.wallets w join public.accounts a on a.id = w.account_id and a.user_id = w.user_id
    where w.user_id = (select auth.uid())
  ), budgets as (
    select 'wallet'::text as location_type, b.wallet_id as location_id, b.assigned_amount, b.rollover_amount
    from public.wallet_budgets b
    where b.user_id = (select auth.uid()) and b.period_month = p_period_month and b.wallet_id is not null
    union all
    select 'account'::text, b.account_id, b.assigned_amount, b.rollover_amount
    from public.wallet_budgets b
    where b.user_id = (select auth.uid()) and b.period_month = p_period_month and b.account_id is not null and b.wallet_id is null
  ), flows as (
    select 'wallet'::text as location_type, t.wallet_id as location_id, 0::numeric as transfer_in, t.amount as transfer_out, 0::numeric as spent
    from public.transactions t where t.user_id = (select auth.uid()) and t.type = 'Transferencia' and t.status = 'confirmada'
      and t.wallet_id is not null and t.occurred_at >= p_period_month and t.occurred_at < (p_period_month + interval '1 month')
    union all
    select 'wallet', t.destination_wallet_id, t.amount, 0::numeric, 0::numeric
    from public.transactions t where t.user_id = (select auth.uid()) and t.type = 'Transferencia' and t.status = 'confirmada'
      and t.destination_wallet_id is not null and t.occurred_at >= p_period_month and t.occurred_at < (p_period_month + interval '1 month')
    union all
    select 'account', t.account_id, 0::numeric, t.amount, 0::numeric
    from public.transactions t where t.user_id = (select auth.uid()) and t.type = 'Transferencia' and t.status = 'confirmada'
      and t.wallet_id is null and t.occurred_at >= p_period_month and t.occurred_at < (p_period_month + interval '1 month')
    union all
    select 'account', t.destination_account_id, t.amount, 0::numeric, 0::numeric
    from public.transactions t where t.user_id = (select auth.uid()) and t.type = 'Transferencia' and t.status = 'confirmada'
      and t.destination_account_id is not null and t.destination_wallet_id is null
      and t.occurred_at >= p_period_month and t.occurred_at < (p_period_month + interval '1 month')
    union all
    select 'wallet', t.wallet_id, 0::numeric, 0::numeric, t.amount
    from public.transactions t where t.user_id = (select auth.uid()) and t.type = 'Gasto' and t.status = 'confirmada'
      and t.wallet_id is not null and t.occurred_at >= p_period_month and t.occurred_at < (p_period_month + interval '1 month')
    union all
    select 'account', t.account_id, 0::numeric, 0::numeric, t.amount
    from public.transactions t where t.user_id = (select auth.uid()) and t.type = 'Gasto' and t.status = 'confirmada'
      and t.wallet_id is null and t.occurred_at >= p_period_month and t.occurred_at < (p_period_month + interval '1 month')
  ), flow_totals as (
    select location_type, location_id, sum(transfer_in) as transfer_in,
      sum(transfer_out) as transfer_out, sum(spent) as spent
    from flows group by location_type, location_id
  ), status as (
    select t.location_type, t.location_id, t.account_id, t.account_name, t.location_name,
      t.category_id, c.name as category_name, coalesce(b.assigned_amount, 0) as assigned_amount,
      coalesce(b.rollover_amount, 0) as rollover_amount, coalesce(f.transfer_in, 0) as transfer_in,
      coalesce(f.transfer_out, 0) as transfer_out, coalesce(f.spent, 0) as spent
    from targets t
    left join budgets b using (location_type, location_id)
    left join flow_totals f using (location_type, location_id)
    left join public.categories c on c.id = t.category_id and c.user_id = (select auth.uid())
  )
  select s.location_type, s.location_id, s.account_id, s.account_name, s.location_name,
    s.category_id, s.category_name, s.assigned_amount, s.rollover_amount, s.transfer_in,
    s.transfer_out, s.spent,
    s.assigned_amount + s.rollover_amount + s.transfer_in - s.transfer_out - s.spent,
    (s.assigned_amount + s.rollover_amount > 0 or s.transfer_in > 0)
  from status s order by s.account_name, s.location_type, s.location_name;
$$;

revoke all on function public.get_transaction_location_status(date) from public, anon;
grant execute on function public.get_transaction_location_status(date) to authenticated;

create or replace function public.validate_transaction_transfer()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  source_owner uuid;
  destination_owner uuid;
  source_has_wallets boolean;
  destination_has_wallets boolean;
  category_owner uuid;
  effective_category uuid;
  period_start date;
begin
  select a.user_id, a.has_wallets or exists (
    select 1 from public.wallets w where w.account_id = a.id
  ) into source_owner, source_has_wallets
  from public.accounts a where a.id = new.account_id;
  if source_owner is distinct from new.user_id then raise exception 'Source account must belong to the transaction owner'; end if;
  if (source_has_wallets and new.wallet_id is null)
    or (new.wallet_id is not null and not exists (
      select 1 from public.wallets w where w.id = new.wallet_id and w.account_id = new.account_id and w.user_id = new.user_id
    )) then raise exception 'Source pocket must belong to the source account owner'; end if;

  if new.status = 'confirmada' and new.type in ('Gasto', 'Ingreso', 'Transferencia') and new.category_id is null then
    raise exception 'A category is required for this transaction';
  end if;
  if new.category_id is not null then
    select c.user_id into category_owner from public.categories c where c.id = new.category_id;
    if category_owner is distinct from new.user_id then raise exception 'Category must belong to the transaction owner'; end if;
  end if;

  if new.type <> 'Transferencia' then
    if new.destination_account_id is not null or new.destination_wallet_id is not null or new.destination_category_id is not null then
      raise exception 'Destination fields are only valid for transfers';
    end if;
    if new.status = 'confirmada' and new.type in ('Gasto', 'Ingreso') and source_has_wallets and new.wallet_id is null then
      raise exception 'Choose a pocket for transactions in an account with pockets';
    end if;
    if new.status = 'confirmada' and new.type = 'Ingreso' then
      period_start := date_trunc('month', new.occurred_at::timestamp)::date;
      effective_category := public.get_effective_location_category(new.user_id, new.account_id, new.wallet_id, period_start);
      if effective_category is distinct from new.category_id then
        raise exception 'Income category must match its assigned account or pocket category';
      end if;
    end if;
    return new;
  end if;

  if new.category_id is null or new.destination_category_id is null or new.destination_account_id is null then
    raise exception 'A source and destination category and account are required for transfers';
  end if;
  if new.account_id = new.destination_account_id
    and coalesce(new.wallet_id, '00000000-0000-0000-0000-000000000000'::uuid)
      = coalesce(new.destination_wallet_id, '00000000-0000-0000-0000-000000000000'::uuid) then
    raise exception 'Transfer source and destination must be different';
  end if;
  select a.user_id, a.has_wallets or exists (
    select 1 from public.wallets w where w.account_id = a.id
  ) into destination_owner, destination_has_wallets
  from public.accounts a where a.id = new.destination_account_id;
  if destination_owner is distinct from new.user_id then raise exception 'Destination account must belong to the transaction owner'; end if;
  if (destination_has_wallets and new.destination_wallet_id is null)
    or (new.destination_wallet_id is not null and not exists (
      select 1 from public.wallets w where w.id = new.destination_wallet_id and w.account_id = new.destination_account_id and w.user_id = new.user_id
    )) then raise exception 'Destination pocket must belong to the destination account owner'; end if;
  select c.user_id into category_owner from public.categories c where c.id = new.destination_category_id;
  if category_owner is distinct from new.user_id then raise exception 'Destination category must belong to the transaction owner'; end if;

  if new.status = 'confirmada' then
    period_start := date_trunc('month', new.occurred_at::timestamp)::date;
    effective_category := public.get_effective_location_category(new.user_id, new.account_id, new.wallet_id, period_start);
    if effective_category is distinct from new.category_id then raise exception 'Transfer source category does not match the month assignment'; end if;
    effective_category := public.get_effective_location_category(new.user_id, new.destination_account_id, new.destination_wallet_id, period_start);
    if effective_category is distinct from new.destination_category_id then raise exception 'Transfer destination category does not match the month assignment'; end if;
  end if;
  return new;
end;
$$;

drop trigger if exists transactions_validate_transfer on public.transactions;
create trigger transactions_validate_transfer
before insert or update of type, status, user_id, occurred_at, account_id, wallet_id, category_id,
  destination_account_id, destination_wallet_id, destination_category_id
on public.transactions
for each row execute function public.validate_transaction_transfer();

create or replace function public.validate_expense_location_budget()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  account_owner uuid;
  account_name text;
  account_has_wallets boolean;
  location_owner uuid;
  location_name text;
  location_category uuid;
  assigned_amount numeric := 0;
  rollover_amount numeric := 0;
  transfer_in numeric := 0;
  period_start date;
begin
  if new.type <> 'Gasto' or new.status <> 'confirmada' then return new; end if;
  perform a.id from public.accounts a where a.id = new.account_id for update;
  select a.user_id, a.name, a.has_wallets or exists (
    select 1 from public.wallets w where w.account_id = a.id
  ) into account_owner, account_name, account_has_wallets
  from public.accounts a where a.id = new.account_id;
  if account_owner is distinct from new.user_id then raise exception 'La cuenta seleccionada no pertenece a este usuario'; end if;
  if account_has_wallets and new.wallet_id is null then
    raise exception 'La cuenta «%» organiza su presupuesto por bolsillos. Elige el bolsillo para registrar el gasto.', account_name;
  end if;
  if new.wallet_id is not null then
    select w.user_id, account_name || ' / ' || w.name
      into location_owner, location_name
    from public.wallets w where w.id = new.wallet_id and w.account_id = new.account_id;
  else
    location_owner := account_owner; location_name := account_name;
  end if;
  if location_owner is distinct from new.user_id then raise exception 'El bolsillo seleccionado no pertenece a la cuenta elegida'; end if;
  period_start := date_trunc('month', new.occurred_at::timestamp)::date;
  location_category := public.get_effective_location_category(new.user_id, new.account_id, new.wallet_id, period_start);
  if location_category is null then
    raise exception 'No se puede registrar el gasto: «%» no tiene una categoría asignada. Registra primero un ingreso o una transferencia para asignarla.', location_name;
  end if;
  if new.category_id is distinct from location_category then
    raise exception 'La categoría del gasto debe coincidir con la categoría asignada a «%»', location_name;
  end if;
  if new.wallet_id is not null then
    select coalesce(b.assigned_amount, 0), coalesce(b.rollover_amount, 0)
      into assigned_amount, rollover_amount
    from (select 1) seed left join public.wallet_budgets b
      on b.user_id = new.user_id and b.wallet_id = new.wallet_id and b.period_month = period_start;
    select coalesce(sum(t.amount), 0) into transfer_in from public.transactions t
    where t.user_id = new.user_id and t.type = 'Transferencia' and t.status = 'confirmada'
      and t.destination_wallet_id = new.wallet_id and t.destination_category_id = location_category
      and t.occurred_at >= period_start and t.occurred_at < (period_start + interval '1 month');
  else
    select coalesce(b.assigned_amount, 0), coalesce(b.rollover_amount, 0)
      into assigned_amount, rollover_amount
    from (select 1) seed left join public.wallet_budgets b
      on b.user_id = new.user_id and b.account_id = new.account_id and b.wallet_id is null and b.period_month = period_start;
    select coalesce(sum(t.amount), 0) into transfer_in from public.transactions t
    where t.user_id = new.user_id and t.type = 'Transferencia' and t.status = 'confirmada'
      and t.destination_account_id = new.account_id and t.destination_wallet_id is null
      and t.destination_category_id = location_category
      and t.occurred_at >= period_start and t.occurred_at < (period_start + interval '1 month');
  end if;
  if assigned_amount + rollover_amount <= 0 and transfer_in <= 0 then
    raise exception 'No se puede registrar el gasto: «%» tiene la categoría «%», pero no tiene presupuesto asignado para este mes. Registra un ingreso o recibe una transferencia en este destino.', location_name,
      (select c.name from public.categories c where c.id = location_category and c.user_id = new.user_id);
  end if;
  return new;
end;
$$;
