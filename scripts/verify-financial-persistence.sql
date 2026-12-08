-- Administrator-run, bounded probe of the deployed schema. No DDL or Auth users.
-- Only generated fixture IDs are written; every fixture and trigger write rolls back.
-- JWT claims plus SET ROLE exercise SQL policies, not Auth token verification.
begin;
set local statement_timeout = '15s';
set local lock_timeout = '2s';

do $$
declare
  v_owner uuid;
  v_outsider uuid := gen_random_uuid();
  v_source uuid := gen_random_uuid();
  v_destination uuid := gen_random_uuid();
  v_empty uuid := gen_random_uuid();
  v_latest_a uuid := gen_random_uuid();
  v_latest_b uuid := gen_random_uuid();
  v_foreign uuid := gen_random_uuid();
  v_pocket_account uuid := gen_random_uuid();
  v_pocket uuid := gen_random_uuid();
  v_category_a uuid := gen_random_uuid();
  v_category_b uuid := gen_random_uuid();
  v_income uuid := gen_random_uuid();
  v_submission uuid := gen_random_uuid();
  v_transfer uuid := gen_random_uuid();
  v_review uuid := gen_random_uuid();
  v_budget uuid;
  v_amount numeric;
  v_count integer;
  v_rejected boolean;
begin
  -- Read an identity internally; never select or alter existing financial rows.
  select id into v_owner from auth.users order by created_at limit 1;
  if v_owner is null then raise exception 'An existing fixture principal is required'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  insert into public.categories(id, user_id, name, description) values
    (v_category_a, v_owner, 'Persistence probe ' || v_category_a, 'Synthetic source'),
    (v_category_b, v_owner, 'Persistence probe ' || v_category_b, 'Synthetic destination');
  insert into public.accounts(id, user_id, name, currency_code, has_wallets) values
    (v_source, v_owner, 'Persistence probe ' || v_source, 'COP', false),
    (v_destination, v_owner, 'Persistence probe ' || v_destination, 'COP', false),
    (v_empty, v_owner, 'Persistence probe ' || v_empty, 'COP', false),
    (v_latest_a, v_owner, 'Persistence probe ' || v_latest_a, 'COP', false),
    (v_latest_b, v_owner, 'Persistence probe ' || v_latest_b, 'COP', false),
    (v_foreign, v_owner, 'Persistence probe ' || v_foreign, 'USDC', false),
    (v_pocket_account, v_owner, 'Persistence probe ' || v_pocket_account, 'COP', true);
  insert into public.wallets(id, user_id, account_id, name)
    values(v_pocket, v_owner, v_pocket_account, 'Persistence probe ' || v_pocket);

  v_rejected := false;
  begin
    update public.accounts set category_id = v_category_a where id = v_source;
  exception when raise_exception then v_rejected := true;
  end;
  if not v_rejected then raise exception 'Direct category assignment was accepted'; end if;

  v_rejected := false;
  begin
    insert into public.transactions(user_id, occurred_at, type, status, account_id, category_id, amount)
      values(v_owner, '2026-11-10', 'Gasto', 'confirmada', v_empty, v_category_a, 10);
  exception when raise_exception then v_rejected := true;
  end;
  if not v_rejected then raise exception 'Unfunded expense was accepted'; end if;

  insert into public.transactions(id, user_id, occurred_at, type, status, account_id, category_id, amount, submission_id)
    values(v_income, v_owner, '2026-11-10', 'Ingreso', 'pendiente_revision', v_source, v_category_a, 20000, v_submission);
  select assigned_amount into v_amount from public.wallet_budgets where account_id = v_source and period_month = '2026-11-01';
  if coalesce(v_amount, 0) <> 0 then raise exception 'Pending income funded a budget'; end if;
  if exists(select 1 from public.accounts where id = v_source and category_id is not null) then
    raise exception 'Pending income assigned a category';
  end if;

  update public.transactions set status = 'confirmada' where id = v_income;
  select assigned_amount, id into v_amount, v_budget from public.wallet_budgets where account_id = v_source and period_month = '2026-11-01';
  if v_amount is distinct from 20000::numeric then raise exception 'Income budget synchronization failed'; end if;
  if public.get_effective_location_category(v_owner, v_source, null, '2026-11-01') is distinct from v_category_a then
    raise exception 'Income category inheritance failed';
  end if;
  if exists(select 1 from public.accounts where id = v_source and category_id is not null) then
    raise exception 'Monthly assignment unexpectedly changed the legacy account category';
  end if;

  -- Same-transaction timestamps must not make next month's default ambiguous.
  insert into public.transactions(user_id, occurred_at, type, status, account_id, category_id, amount)
    values
      (v_owner, '2026-12-10', 'Ingreso', 'confirmada', v_latest_a, v_category_a, 100),
      (v_owner, '2026-12-10', 'Ingreso', 'confirmada', v_latest_b, v_category_a, 100);
  if public.get_effective_location_category(v_owner, v_latest_a, null, '2026-12-01') is distinct from v_category_a
    or public.get_effective_location_category(v_owner, v_latest_b, null, '2026-12-01') is distinct from v_category_a then
    raise exception 'A category could not group multiple locations within one month';
  end if;
  if public.get_effective_location_category(v_owner, v_latest_a, null, '2027-01-01') is not null
    or public.get_effective_location_category(v_owner, v_latest_b, null, '2027-01-01') is distinct from v_category_a then
    raise exception 'The latest monthly category assignment was not inherited deterministically';
  end if;

  v_rejected := false;
  begin
    insert into public.transactions(user_id, occurred_at, type, status, account_id, category_id, amount)
      values(v_owner, '2026-11-12', 'Ingreso', 'confirmada', v_source, v_category_b, 1);
  exception when raise_exception then v_rejected := true;
  end;
  if not v_rejected then raise exception 'A location with confirmed movements was reassigned'; end if;

  insert into public.transactions(user_id, occurred_at, type, status, account_id, category_id, amount)
    values(v_owner, '2026-11-10', 'Ingreso', 'confirmada', v_destination, v_category_b, 15000);
  insert into public.transactions(id, user_id, occurred_at, type, status, account_id, category_id, amount, destination_account_id, destination_category_id)
    values(v_transfer, v_owner, '2026-11-11', 'Transferencia', 'confirmada', v_source, v_category_a, 5000, v_destination, v_category_b);

  -- Transfer debits/credits are applied once by summaries, not re-added to funding.
  select assigned_amount - 5000 into v_amount from public.wallet_budgets where account_id = v_source and period_month = '2026-11-01';
  if v_amount is distinct from 15000::numeric then raise exception 'Transfer source funding changed unexpectedly'; end if;
  select assigned_amount + 5000 into v_amount from public.wallet_budgets where account_id = v_destination and period_month = '2026-11-01';
  if v_amount is distinct from 20000::numeric then raise exception 'Transfer destination funding changed unexpectedly'; end if;

  v_rejected := false;
  begin
    insert into public.transactions(user_id, occurred_at, type, status, account_id, category_id, amount, submission_id)
      values(v_owner, '2026-11-10', 'Ingreso', 'confirmada', v_source, v_category_a, 20000, v_submission);
  exception when unique_violation then v_rejected := true;
  end;
  if not v_rejected then raise exception 'Duplicate submission was not rejected'; end if;
  select count(*) into v_count from public.transactions where user_id = v_owner and submission_id = v_submission;
  if v_count <> 1 then raise exception 'Submission retry duplicated income'; end if;
  select assigned_amount into v_amount from public.wallet_budgets where id = v_budget;
  if v_amount is distinct from 20000::numeric then raise exception 'Submission retry changed funding'; end if;

  update public.transactions set amount = 22000 where id = v_income;
  select assigned_amount into v_amount from public.wallet_budgets where id = v_budget;
  if v_amount is distinct from 22000::numeric then raise exception 'Income edit did not synchronize funding'; end if;
  update public.transactions set status = 'descartada' where id = v_income;
  select assigned_amount into v_amount from public.wallet_budgets where id = v_budget;
  if v_amount is distinct from 0::numeric then raise exception 'Discarded income still funds budget'; end if;

  insert into public.transactions(user_id, occurred_at, type, status, account_id, wallet_id, category_id, amount)
    values(v_owner, '2026-11-10', 'Ingreso', 'confirmada', v_pocket_account, v_pocket, v_category_a, 100);
  if public.get_effective_location_category(v_owner, v_pocket_account, v_pocket, '2026-11-01') is distinct from v_category_a
    or exists(select 1 from public.wallets where id = v_pocket and category_id is not null)
    or exists(select 1 from public.accounts where id = v_pocket_account and category_id is not null) then
    raise exception 'Pocket category was not isolated from its parent';
  end if;
  select assigned_amount into v_amount from public.wallet_budgets where wallet_id = v_pocket and period_month = '2026-11-01';
  if v_amount is distinct from 100::numeric then raise exception 'Pocket income did not fund its budget'; end if;
  v_rejected := false;
  begin
    insert into public.transactions(user_id, occurred_at, type, status, account_id, wallet_id, category_id, amount)
      values(v_owner, '2026-11-10', 'Gasto', 'confirmada', v_source, v_pocket, v_category_a, 10);
  exception when raise_exception then v_rejected := true;
  end;
  if not v_rejected then raise exception 'Mismatched pocket/account was accepted'; end if;
  v_rejected := false;
  begin
    insert into public.location_category_assignments(user_id, period_month, account_id, category_id)
      values(v_owner, '2026-12-01', v_empty, v_category_a);
  exception when insufficient_privilege then v_rejected := true;
  end;
  if not v_rejected then raise exception 'Authenticated direct category mapping write was accepted'; end if;
  v_rejected := false;
  begin
    insert into public.transactions(user_id, occurred_at, type, status, account_id, category_id, amount)
      values(v_owner, '2026-11-10', 'Gasto', 'confirmada', v_pocket_account, v_category_a, 10);
  exception when raise_exception then v_rejected := true;
  end;
  if not v_rejected then raise exception 'Pocketed account accepted an expense without a pocket'; end if;

  insert into public.transactions(user_id, occurred_at, type, status, account_id, category_id, amount, source_cop_rate, source_cop_rate_date, source_cop_rate_source)
    values(v_owner, '2026-11-10', 'Ingreso', 'confirmada', v_foreign, v_category_a, 100, 3900, '2026-11-10', 'manual');
  select assigned_amount into v_amount from public.wallet_budgets where account_id = v_foreign and period_month = '2026-11-01';
  if v_amount is distinct from 100::numeric then raise exception 'Foreign income budget changed units'; end if;
  v_rejected := false;
  begin
    insert into public.transactions(user_id, occurred_at, type, status, account_id, category_id, amount, destination_account_id, destination_category_id, source_cop_rate, source_cop_rate_date, source_cop_rate_source)
      values(v_owner, '2026-11-11', 'Transferencia', 'confirmada', v_foreign, v_category_a, 100, v_destination, v_category_b, 3900, '2026-11-11', 'manual');
  exception when raise_exception then v_rejected := true;
  end;
  if not v_rejected then raise exception 'Cross-currency transfer without actual credit was accepted'; end if;
  insert into public.transactions(user_id, occurred_at, type, status, account_id, category_id, amount, destination_account_id, destination_category_id, destination_amount, source_cop_rate, source_cop_rate_date, source_cop_rate_source, destination_cop_rate, destination_cop_rate_date, destination_cop_rate_source)
    values(v_owner, '2026-11-11', 'Transferencia', 'confirmada', v_foreign, v_category_a, 100, v_destination, v_category_b, 390000, 3900, '2026-11-11', 'manual', 1, '2026-11-11', 'cop');
  select count(*) into v_count from public.transactions where account_id = v_foreign and type = 'Transferencia' and amount = 100 and destination_amount = 390000;
  if v_count <> 1 then raise exception 'Cross-currency actual amounts were not persisted'; end if;

  insert into public.budget_rollover_reviews(id, user_id, source_budget_id, source_period_month, target_period_month, account_id, amount)
    values(v_review, v_owner, v_budget, '2026-11-01', '2026-12-01', v_source, 11207);
  perform public.assign_rollover_category(v_review, v_category_a);
  perform public.assign_rollover_category(v_review, v_category_a);
  select rollover_amount into v_amount from public.category_budgets where user_id = v_owner and category_id = v_category_a and period_month = '2026-12-01';
  if v_amount is distinct from 11207::numeric then raise exception 'Repeated rollover assignment duplicated carry'; end if;
  perform public.assign_rollover_category(v_review, v_category_b);
  select rollover_amount into v_amount from public.category_budgets where user_id = v_owner and category_id = v_category_a and period_month = '2026-12-01';
  if v_amount is distinct from 0::numeric then raise exception 'Reassignment retained old carry'; end if;
  select rollover_amount into v_amount from public.category_budgets where user_id = v_owner and category_id = v_category_b and period_month = '2026-12-01';
  if v_amount is distinct from 11207::numeric then raise exception 'Reassignment lost carry'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', v_outsider, 'role', 'authenticated')::text, true);
  if exists(select 1 from public.accounts where id in (v_source, v_destination, v_empty))
    or exists(select 1 from public.transactions where id in (v_income, v_transfer))
    or exists(select 1 from public.wallet_budgets where id = v_budget)
    or exists(select 1 from public.budget_rollover_reviews where id = v_review)
    or exists(select 1 from public.location_category_assignments
      where account_id in (v_source, v_latest_a, v_latest_b, v_pocket_account)) then
    raise exception 'Cross-owner fixture read was allowed';
  end if;
  update public.transactions set amount = 1 where id = v_transfer;
  get diagnostics v_count = row_count;
  if v_count <> 0 then raise exception 'Cross-owner transaction update was allowed'; end if;
  v_rejected := false;
  begin
    perform public.assign_rollover_category(v_review, v_category_a);
  exception when raise_exception then v_rejected := true;
  end;
  if not v_rejected then raise exception 'Cross-owner rollover assignment was allowed'; end if;
  v_rejected := false;
  begin
    insert into public.categories(user_id, name, description)
      values(v_owner, 'Persistence probe ' || gen_random_uuid(), 'Forbidden synthetic owner');
  exception when insufficient_privilege then v_rejected := true;
  end;
  if not v_rejected then raise exception 'Forged owner insert was accepted'; end if;
  execute 'reset role';
end $$;
rollback;
select 'Financial persistence, retry and scoped SQL isolation checks passed; all fixtures rolled back' as verification;
