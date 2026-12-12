-- Validate occurrence links at the database boundary, including direct API writes.
create or replace function public.validate_recurring_obligation_transaction()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_obligation public.recurring_obligations%rowtype;
  v_day_offset integer;
  v_month_offset integer;
  v_month_interval integer;
  v_anchor_day integer;
begin
  if new.recurring_obligation_id is null then
    return new;
  end if;
  if new.type <> 'Gasto' or new.status <> 'confirmada' or new.recurring_due_date is null then
    raise exception 'Recurring obligations can only link to a confirmed expense';
  end if;
  if (select auth.uid()) is null or new.user_id is distinct from (select auth.uid()) then
    raise exception 'Recurring obligation is unavailable';
  end if;

  select * into v_obligation
  from public.recurring_obligations
  where id = new.recurring_obligation_id and user_id = new.user_id;
  if not found or v_obligation.paused_at is not null or v_obligation.archived_at is not null then
    raise exception 'Recurring obligation is unavailable';
  end if;
  if new.occurred_at < v_obligation.start_date
    or (v_obligation.end_date is not null and new.occurred_at > v_obligation.end_date)
    or new.recurring_due_date < v_obligation.start_date
    or (v_obligation.end_date is not null and new.recurring_due_date > v_obligation.end_date) then
    raise exception 'Expense date is outside the recurring obligation period';
  end if;

  v_day_offset := new.recurring_due_date - v_obligation.start_date;
  if v_obligation.recurrence = 'weekly' and mod(v_day_offset, 7) <> 0 then
    raise exception 'Date is not a scheduled recurring occurrence';
  elsif v_obligation.recurrence = 'every_n_days' and mod(v_day_offset, v_obligation.interval_days) <> 0 then
    raise exception 'Date is not a scheduled recurring occurrence';
  elsif v_obligation.recurrence in ('monthly', 'quarterly', 'annual') then
    v_month_interval := case v_obligation.recurrence when 'monthly' then 1 when 'quarterly' then 3 else 12 end;
    v_month_offset := (extract(year from new.recurring_due_date)::integer - extract(year from v_obligation.start_date)::integer) * 12
      + extract(month from new.recurring_due_date)::integer - extract(month from v_obligation.start_date)::integer;
    v_anchor_day := least(
      extract(day from v_obligation.start_date)::integer,
      extract(day from (date_trunc('month', new.recurring_due_date) + interval '1 month - 1 day'))::integer
    );
    if v_month_offset < 0 or mod(v_month_offset, v_month_interval) <> 0
      or extract(day from new.recurring_due_date)::integer <> v_anchor_day then
      raise exception 'Date is not a scheduled recurring occurrence';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists transactions_validate_recurring_obligation on public.transactions;
create trigger transactions_validate_recurring_obligation
  before insert or update on public.transactions
  for each row execute function public.validate_recurring_obligation_transaction();
revoke all on function public.validate_recurring_obligation_transaction() from public, anon, authenticated;
