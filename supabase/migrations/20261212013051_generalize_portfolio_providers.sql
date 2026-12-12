-- Keep Trii as the first adapter while making connections and imported data multi-broker.
alter table public.trii_oauth_vault rename to portfolio_provider_connections;
alter table public.portfolio_provider_connections
  add column id uuid not null default gen_random_uuid(),
  add column provider text not null default 'trii' check (provider ~ '^[a-z][a-z0-9_-]{1,40}$'),
  add column broker_name text not null default 'Trii' check (length(btrim(broker_name)) between 1 and 100),
  add constraint portfolio_provider_connections_id_user_unique unique (id, user_id),
  add constraint portfolio_provider_connections_user_provider_broker_unique unique (user_id, provider, broker_name);
alter table public.portfolio_provider_connections drop constraint trii_oauth_vault_pkey;
alter table public.portfolio_provider_connections add constraint portfolio_provider_connections_pkey primary key (id);

alter table public.portfolio_snapshots
  add column connection_id uuid,
  add column broker_name text not null default 'Trii' check (length(btrim(broker_name)) between 1 and 100);
alter table public.portfolio_snapshots drop constraint if exists portfolio_snapshots_provider_check;
alter table public.portfolio_snapshots add constraint portfolio_snapshots_provider_check
  check (provider ~ '^[a-z][a-z0-9_-]{1,40}$');
alter table public.portfolio_snapshots add constraint portfolio_snapshots_connection_owner_fkey
  foreign key (connection_id, user_id) references public.portfolio_provider_connections(id, user_id) on delete set null (connection_id);
create index portfolio_snapshots_connection_time_idx on public.portfolio_snapshots(connection_id, captured_at desc);

alter table public.portfolio_provider_movements
  add column connection_id uuid,
  add column broker_name text not null default 'Trii' check (length(btrim(broker_name)) between 1 and 100);
alter table public.portfolio_provider_movements drop constraint if exists portfolio_provider_movements_provider_check;
alter table public.portfolio_provider_movements add constraint portfolio_provider_movements_provider_check
  check (provider ~ '^[a-z][a-z0-9_-]{1,40}$');
alter table public.portfolio_provider_movements add constraint portfolio_provider_movements_connection_owner_fkey
  foreign key (connection_id, user_id) references public.portfolio_provider_connections(id, user_id) on delete set null (connection_id);
create index portfolio_provider_movements_connection_time_idx on public.portfolio_provider_movements(connection_id, occurred_at desc);
