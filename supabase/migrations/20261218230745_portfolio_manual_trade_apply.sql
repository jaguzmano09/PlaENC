alter table public.portfolio_manual_activity add column position_id uuid;

drop policy manual_activity_owner on public.portfolio_manual_activity;
create policy manual_activity_select on public.portfolio_manual_activity for select to authenticated
  using ((select auth.uid()) = user_id);
create policy manual_activity_insert on public.portfolio_manual_activity for insert to authenticated
  with check ((select auth.uid()) = user_id and position_id is null);
create policy manual_activity_delete on public.portfolio_manual_activity for delete to authenticated
  using ((select auth.uid()) = user_id and position_id is null);

create function public.apply_manual_portfolio_trade(
  p_request_id uuid, p_position_id uuid, p_version timestamptz,
  p_type text, p_date date, p_amount numeric, p_quantity numeric
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_position public.portfolio_positions%rowtype;
  v_previous public.portfolio_manual_activity%rowtype;
  v_quantity numeric;
  v_cost numeric;
  v_value numeric;
begin
  if v_user is null or p_request_id is null or p_position_id is null or p_version is null
    or p_type not in ('buy', 'sell') or p_date is distinct from (now() at time zone 'America/Bogota')::date
    or p_amount is null or p_amount < 0.000001 or p_amount >= 1e14 or p_amount <> round(p_amount, 6)
    or p_quantity is null or p_quantity < 0.0000000001 or p_quantity >= 1e14 or p_quantity <> round(p_quantity, 10) then
    raise exception 'Invalid trade';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_request_id::text, 0));
  select * into v_previous from public.portfolio_manual_activity where id = p_request_id;
  if found then
    if v_previous.user_id = v_user and v_previous.position_id = p_position_id
      and v_previous.movement_type = p_type and v_previous.occurred_at = p_date
      and v_previous.amount = p_amount and v_previous.quantity = p_quantity then return; end if;
    raise exception 'Invalid request';
  end if;
  select * into v_position from public.portfolio_positions
    where id = p_position_id and user_id = v_user for update;
  if not found or v_position.updated_at <> p_version or v_position.asset_type not in ('stock', 'etf')
    or v_position.cost_basis <= 0 then raise exception 'Position unavailable or changed'; end if;
  v_quantity := case when p_type = 'buy' then v_position.quantity + p_quantity else v_position.quantity - p_quantity end;
  if v_quantity <= 0 or v_quantity >= 1e14 then raise exception 'Invalid resulting quantity'; end if;
  v_cost := case when p_type = 'buy' then round((v_position.quantity * v_position.cost_basis + p_amount) / v_quantity, 6)
    else v_position.cost_basis end;
  if v_cost <= 0 or v_cost >= 1e14 then raise exception 'Invalid resulting cost'; end if;
  v_value := case when v_position.current_value is null then null
    else round(v_position.current_value / v_position.quantity * v_quantity, 6) end;
  if v_value >= 1e14 then raise exception 'Invalid resulting value'; end if;
  insert into public.portfolio_manual_activity(id, user_id, position_id, broker_name, asset_name, movement_type,
    occurred_at, currency_code, amount, quantity, sold_cost)
  values (p_request_id, v_user, p_position_id, v_position.broker_name, v_position.asset_name, p_type,
    p_date, v_position.currency_code, p_amount, p_quantity,
    case when p_type = 'sell' then round(p_quantity * v_position.cost_basis, 6) else null end);
  update public.portfolio_positions set quantity = v_quantity, cost_basis = v_cost, current_value = v_value,
    updated_at = clock_timestamp(), change_pct = null, change_compared_at = null
  where id = p_position_id and user_id = v_user;
end;
$$;
revoke all on function public.apply_manual_portfolio_trade(uuid, uuid, timestamptz, text, date, numeric, numeric) from public, anon;
grant execute on function public.apply_manual_portfolio_trade(uuid, uuid, timestamptz, text, date, numeric, numeric) to authenticated;
