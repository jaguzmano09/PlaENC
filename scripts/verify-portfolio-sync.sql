-- Read-only production probe for the scheduled portfolio refresh.
-- Run it in the Supabase SQL editor after a scheduled window. No DDL, no writes,
-- no secret values, no position names and no amounts. Aggregates only.
--
-- Expected schedule (America/Bogota):
--   weekdays 09:30, 12:30, 15:30  -> portfolio-trii-weekdays
--   weekends 10:00                -> portfolio-trii-weekends

set statement_timeout = '20s';

-- 1. Jobs exist with the intended cron expressions.
select jobid, jobname, schedule, active
from cron.job
where jobname like 'portfolio-trii-%'
order by jobname;

-- 2. Most recent scheduled runs and their outcome. A successful run only means
--    pg_net queued the signed request; check the endpoint response next.
select job.jobname,
       details.status,
       details.start_time,
       details.end_time,
       left(coalesce(details.return_message, ''), 160) as return_message
from cron.job_run_details as details
join cron.job on job.jobid = details.jobid
where job.jobname like 'portfolio-trii-%'
order by details.start_time desc
limit 12;

-- 3. Endpoint responses queued by pg_net. status_code 200 requires the sync
--    route to have accepted the HMAC signature. No response body is selected.
select id,
       status_code,
       timed_out,
       left(coalesce(error_msg, ''), 160) as error_msg,
       created
from net._http_response
order by created desc
limit 12;

-- 4. Connection health without identifying the member: only counts and the
--    oldest/newest timestamps. consecutive_failures > 0 means the last attempt
--    failed and the previous cut is being preserved.
select provider,
       count(*) as connections,
       count(*) filter (where last_success_at is not null) as with_success,
       count(*) filter (where consecutive_failures > 0) as failing,
       count(*) filter (where last_error_code is not null) as with_error,
       min(last_success_at) as oldest_success,
       max(last_success_at) as newest_success,
       max(consecutive_failures) as worst_failure_streak
from public.portfolio_provider_connections
group by provider
order by provider;

-- 5. Freshness of the newest snapshot per connection, without amounts, names
--    or provider asset identifiers. A scheduled run should move these forward.
select snapshot.provider,
       snapshot.broker_name,
       max(snapshot.captured_at) as newest_cut,
       pg_catalog.now() - max(snapshot.captured_at) as age
from public.portfolio_snapshots as snapshot
group by snapshot.connection_id, snapshot.provider, snapshot.broker_name
order by newest_cut desc
limit 12;

-- 6. Same as 5 but per connection, to confirm a specific configured member was
--    refreshed. Connection ids are operational, not financial data.
select connection.provider,
       connection.broker_name,
       connection.last_sync_at,
       connection.last_success_at,
       connection.last_error_code,
       connection.consecutive_failures
from public.portfolio_provider_connections as connection
order by connection.last_success_at desc nulls last
limit 12;
