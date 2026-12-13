-- Persist quote provenance and operational health without changing old snapshots.
alter table public.portfolio_snapshot_positions
  add column unit_price numeric,
  add column price_source text check (price_source in ('broker', 'quote', 'derived')),
  add column quote_delayed boolean,
  add column market_open boolean,
  add column quoted_at timestamptz,
  add column change_pct numeric,
  add column change_compared_at timestamptz;

alter table public.portfolio_provider_connections
  add column last_sync_at timestamptz,
  add column last_success_at timestamptz,
  add column last_error_code text check (last_error_code is null or last_error_code ~ '^[a-z][a-z0-9_]{1,60}$'),
  add column consecutive_failures integer not null default 0 check (consecutive_failures >= 0),
  add column sync_locked_until timestamptz,
  add column sync_lock_token uuid;

create index portfolio_provider_connections_health_idx
  on public.portfolio_provider_connections(last_success_at);

-- An atomic lease prevents manual and scheduled refreshes from rotating one
-- OAuth token concurrently or writing duplicate current snapshots.
create or replace function public.try_claim_portfolio_sync(
  p_connection_id uuid,
  p_lock_token uuid,
  p_force boolean default false,
  p_min_interval_seconds integer default 60,
  p_lease_seconds integer default 75
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_min_interval_seconds < 0 or p_min_interval_seconds > 86400
    or p_lease_seconds < 30 or p_lease_seconds > 120 then
    raise exception 'Invalid portfolio sync lease';
  end if;

  update public.portfolio_provider_connections as connection
  set last_sync_at = pg_catalog.now(),
      sync_locked_until = pg_catalog.now() + pg_catalog.make_interval(secs => p_lease_seconds),
      sync_lock_token = p_lock_token
  where connection.id = p_connection_id
    and (connection.sync_locked_until is null or connection.sync_locked_until <= pg_catalog.now())
    and (connection.last_sync_at is null or connection.last_sync_at <= pg_catalog.now() - pg_catalog.make_interval(secs => p_min_interval_seconds))
    and (
      p_force
      or not exists (
        select 1 from public.portfolio_snapshots as snapshot
        where snapshot.connection_id = connection.id
          and snapshot.captured_at > pg_catalog.now() - interval '30 minutes'
      )
    );
  return found;
end;
$$;

create or replace function public.finish_portfolio_sync(
  p_connection_id uuid,
  p_lock_token uuid,
  p_succeeded boolean,
  p_error_code text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.portfolio_provider_connections as connection
  set last_success_at = case when p_succeeded then pg_catalog.now() else connection.last_success_at end,
      last_error_code = case
        when p_succeeded then null
        when p_error_code ~ '^[a-z][a-z0-9_]{1,60}$' then p_error_code
        else 'sync_error'
      end,
      consecutive_failures = case when p_succeeded then 0 else connection.consecutive_failures + 1 end,
      sync_locked_until = null,
      sync_lock_token = null
  where connection.id = p_connection_id
    and connection.sync_lock_token = p_lock_token;
  return found;
end;
$$;

revoke all on function public.try_claim_portfolio_sync(uuid, uuid, boolean, integer, integer) from public, anon, authenticated;
revoke all on function public.finish_portfolio_sync(uuid, uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.try_claim_portfolio_sync(uuid, uuid, boolean, integer, integer) to service_role;
grant execute on function public.finish_portfolio_sync(uuid, uuid, boolean, text) to service_role;

-- Admin health is aggregate-only and suppressed for small cohorts to avoid
-- making one member's connection or failure state visible in a personal beta.
create or replace function public.admin_portfolio_sync_health()
returns table (
  privacy_threshold_met boolean,
  connections bigint,
  connected_people bigint,
  successful_24h bigint,
  failing bigint,
  stale_48h bigint
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_people bigint;
begin
  if not exists (
    select 1 from public.user_profiles
    where user_id = auth.uid() and role = 'admin'
  ) then
    raise exception 'Administrator access is required';
  end if;

  select count(distinct connection.user_id)::bigint into v_people
  from public.portfolio_provider_connections as connection;

  if v_people < 5 then
    return query select false, null::bigint, null::bigint, null::bigint, null::bigint, null::bigint;
    return;
  end if;

  return query
  select true,
    count(*)::bigint,
    v_people,
    count(*) filter (where connection.last_success_at >= pg_catalog.now() - interval '24 hours')::bigint,
    count(*) filter (where connection.consecutive_failures > 0)::bigint,
    count(*) filter (where connection.last_success_at is null or connection.last_success_at < pg_catalog.now() - interval '48 hours')::bigint
  from public.portfolio_provider_connections as connection;
end;
$$;

revoke all on function public.admin_portfolio_sync_health() from public, anon;
grant execute on function public.admin_portfolio_sync_health() to authenticated;
