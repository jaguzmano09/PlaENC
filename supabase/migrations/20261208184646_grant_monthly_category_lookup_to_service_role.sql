-- The rollover cron calls an invoker RPC as service_role; it needs SELECT
-- access while direct writes remain restricted to the transaction trigger.
grant select on table public.location_category_assignments to service_role;
