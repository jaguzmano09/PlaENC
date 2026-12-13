-- Schedule read-only Trii refreshes with signed requests. The shared HMAC key
-- stays in Vault; pg_net queues only a timestamp and its signature.
create or replace function public.enqueue_portfolio_sync_cron()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text;
  v_timestamp text;
  v_request_id bigint;
begin
  select secret.decrypted_secret into v_secret
  from vault.decrypted_secrets as secret
  where secret.name = 'portfolio_sync_hmac_secret';

  if v_secret is null then
    raise exception 'Portfolio sync signing secret is unavailable';
  end if;

  v_timestamp := floor(extract(epoch from pg_catalog.clock_timestamp()))::bigint::text;
  select net.http_get(
    url := 'https://plaenc.vercel.app/api/portfolio/trii/sync',
    headers := pg_catalog.jsonb_build_object(
      'x-portfolio-cron-timestamp', v_timestamp,
      'x-portfolio-cron-signature', pg_catalog.encode(extensions.hmac(v_timestamp, v_secret, 'sha256'), 'hex')
    ),
    timeout_milliseconds := 50000
  ) into v_request_id;

  return v_request_id;
end;
$$;

revoke all on function public.enqueue_portfolio_sync_cron() from public, anon, authenticated;

do $schedule$
declare
  v_job_id bigint;
begin
  select jobid into v_job_id from cron.job where jobname = 'portfolio-trii-weekdays';
  if v_job_id is not null then perform cron.unschedule(v_job_id); end if;
  select jobid into v_job_id from cron.job where jobname = 'portfolio-trii-weekends';
  if v_job_id is not null then perform cron.unschedule(v_job_id); end if;

  perform cron.schedule('portfolio-trii-weekdays', '30 14,17,20 * * 1-5', 'select public.enqueue_portfolio_sync_cron()');
  perform cron.schedule('portfolio-trii-weekends', '0 15 * * 0,6', 'select public.enqueue_portfolio_sync_cron()');
end;
$schedule$;
