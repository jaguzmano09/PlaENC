-- Separate a firm expected amount from a non-binding estimate or an unknown amount.
alter table public.recurring_obligations
  add column if not exists expected_amount_kind text not null default 'unknown';

update public.recurring_obligations
set expected_amount_kind = 'estimated'
where expected_amount is not null;

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.recurring_obligations'::regclass and conname = 'recurring_obligations_expected_amount_values_check') then
    alter table public.recurring_obligations add constraint recurring_obligations_expected_amount_values_check check (expected_amount_kind in ('fixed', 'estimated', 'unknown'));
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.recurring_obligations'::regclass and conname = 'recurring_obligations_expected_amount_kind_check') then
    alter table public.recurring_obligations add constraint recurring_obligations_expected_amount_kind_check check ((expected_amount is null) = (expected_amount_kind = 'unknown'));
  end if;
end;
$$;
